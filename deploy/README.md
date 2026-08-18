# Production deployment — ParkFinder

Parameter Store is the source of truth. CI builds immutable per-SHA images. The EC2
instances hold no source code and no persistent secrets, and converge to whatever
Parameter Store says.

---

## Architecture

```
                    ┌──────────────── SOURCE OF TRUTH ────────────────┐
   git (code)  ───►  │  ECR    parkyourvehicle-backend:<sha>           │
                     │         parkyourvehicle-frontend:<sha>          │
                     │  SSM    /parkfinder/prod/env-main      (Secure) │
                     │         /parkfinder/prod/firebase-key  (Secure) │
                     │         /parkfinder/prod/image-tag     (String) │
                     │         /parkfinder/prod/config-version(String) │
                     └────────────────────────────────────────────────┘
                                        │
        ┌───────────────────────────────┼───────────────────────────────┐
   GitHub Actions                 EventBridge rule            SSM State Manager
   push to `prod`             "Parameter Store Change"          every 30 min
   builds + pushes both        on config-version ONLY        (drift correction)
   images, writes image-tag           │                              │
        └───────────────────────────┬─┴──────────────────────────────┘
                                    ▼
        ┌──────────────────────────────────────────────────────────────┐
        │  SSM Automation  parkfinder-prod-rollout                     │
        │    1. single-flight guard  (refuse a concurrent rollout)     │
        │    2. debounce 90s         (collapse a burst of edits)       │
        │    3. instance 1 ─► parkfinder-prod-instance-rollout         │
        │    4. instance 2 ─► same, ONLY if 1 fully passed             │
        └──────────────────────────────────────────────────────────────┘
                                    ▼  per instance
        ┌──────────────────────────────────────────────────────────────┐
        │  refuse unless a peer is healthy → deregister from ALB →      │
        │  drain → re-verify peer → run parkfinder-deploy.sh →          │
        │  deep /health/ready gate → re-register → wait healthy         │
        │  (re-register runs in a `finally`: never left silently out)   │
        └──────────────────────────────────────────────────────────────┘
                                    ▼  on the box, no git / node / npm
   /opt/parkfinder/parkfinder-deploy.sh
     flock ─► ONE get-parameters call (coherent snapshot, --with-decryption)
           ─► short-circuit: running container's config-version label matches? exit 0
           ─► assemble → strip CR → validate → atomic mv → /run/parkfinder/backend.env
                                                            (tmpfs / RAM, 0640 root:docker)
           ─► ECR login → pull both images by SHA
           ─► docker compose up -d --no-build --wait     (recreate in place, never `down`)
           ─► deep gate; on failure restore previous env, recreate, mark bad, exit 1
                                    ▼
                 backend container  →  process.env   (application code unchanged)
```

### Data flow — does the app still get everything?

Yes, and by the same mechanism. The container environment is still populated from
`env_file`, still fed by the same two SecureString parameters, still in the same dotenv
text. Only the **path** changed: `./backend/.env` → `/run/parkfinder/backend.env`.

All ~60 variables the backend reads — `MONGODB_URI`, `JWT_SECRET`, `RAZORPAY_KEY_ID`,
`RAZORPAY_KEY_SECRET`, every `FIREBASE_*`, `EXOTEL_*`, `KWIK_*`, `CLOUDINARY_*`, `SMTP*`,
`REDIS_URL`, … — arrive in `process.env` identically. `dotenv.config()` inside the app
never overrides an already-set variable, so it stays a harmless no-op.

**`env_file` was kept rather than switching to `environment:`** because `env_file` values
are *not* subject to compose `${}` interpolation, while `environment:` values are. With
~60 secrets, a password containing `$` would be silently mangled by the latter.

---

## Cutover — order matters, this is a live system

### Step 1 — safety nets (deploys through the CURRENT pipeline)

`/health/ready`, the firebase guard, and the nginx fix must be live **before** anything
switches to recreate-in-place. Merge to `prod` with the *old* workflow still in place, or
merge everything and accept that the first deploy is the old-style one.

Then, on ONE instance, prove the nginx fix took:

```bash
cd /home/ubuntu/apps
docker compose -f docker-compose.prod.yml up -d --force-recreate backend
curl -f localhost/api/health          # MUST return 200
curl -f localhost/api/health/ready    # MUST return 200
```

**If `/api/health` 502s here, stop.** Nginx is still caching the old backend IP and every
later step is unsafe. Nothing else in this document may proceed.

Then move the ALB target group health check to `/api/health` (it traverses nginx → backend,
so a stale-DNS frontend actually falls out of the load balancer) and lower
`deregistration_delay` to ~30s, or each rolling step costs five minutes:

```bash
aws elbv2 modify-target-group --target-group-arn "$TARGET_GROUP_ARN" \
  --health-check-path /api/health
aws elbv2 modify-target-group-attributes --target-group-arn "$TARGET_GROUP_ARN" \
  --attributes Key=deregistration_delay.timeout_seconds,Value=30
```

### Step 2 — instance prerequisites

`parkfinder-deploy.sh` checks these itself and fails with a clear message, but check
them first so you find out now rather than mid-rollout. On **each** instance:

```bash
docker compose version --short   # must be 2.17+ — older has no --wait-timeout,
                                 # so `up -d --wait` can hang forever on a crash-loop
python3 --version                # ships with Ubuntu; used to parse/validate config
aws --version                    # v2; the script also looks in /usr/local/bin/aws
command -v curl flock            # curl for the health gate, flock to serialise triggers
findmnt -no FSTYPE /run          # must print "tmpfs" — this is what keeps secrets off EBS
```

If `/run` is not tmpfs, stop: the whole "no secrets on disk" property depends on it.

### Step 3 — AWS resources

```bash
cd deploy/aws
export AWS_REGION=ap-south-1
export INSTANCE_IDS=i-xxxxxxxx,i-yyyyyyyy          # rollout order
export TARGET_GROUP_ARN=arn:aws:elasticloadbalancing:...

./setup.sh preflight     # read-only: shows what it found, changes nothing
```

Seed the image tag with what is deployed **right now**, then:

```bash
aws ssm put-parameter --name /parkfinder/prod/image-tag \
  --value "$(git rev-parse origin/prod)" --type String --region ap-south-1

./setup.sh all           # ecr + params + iam roles + automation documents
```

`setup.sh iam` writes `rendered-ec2-instance-role.json` and `rendered-github-actions.json`
(gitignored). Attach those two yourself — the script will not guess which roles they are.
The EC2 role additions are **required before the new deploy will work**: `ssm:GetParameters`,
`kms:Decrypt`, and ECR pull on **both** repositories.

> The EC2 instance role deliberately gets **no** `elasticloadbalancing:*`. Draining happens
> in the Automation role, in AWS. A compromised application container must not hold a
> one-call production outage.

### Step 4 — first new-style deploy

Merge to `prod`. The workflow now builds **both** images, publishes the image tag, ships
`/opt/parkfinder/{docker-compose.yml,parkfinder-deploy.sh}` plus the systemd unit, and
converges — with `--max-concurrency 1 --max-errors 0`, so one instance at a time.

Verify on each box, **while the git checkout is still present and untouched**:

```bash
docker compose ls                        # exactly ONE project, named "apps"
docker volume ls | grep uploads          # apps_uploads_data, and NO new volume
docker network ls | grep parkfinder      # the existing network, not a second one
docker inspect -f '{{index .Config.Labels "com.parkfinder.config-version"}}' parkfinder_backend_prod
ls -l /run/parkfinder/backend.env        # 0640 root:docker, on tmpfs
findmnt -no FSTYPE /run                  # tmpfs — confirms secrets never hit EBS
```

Leave the old checkout in place for a month as a rollback path. Before deleting it:

```bash
sudo grep -rl '/home/ubuntu/apps' /etc/cron* /etc/systemd /home/ubuntu 2>/dev/null
```

Delete `.git` last.

### Step 5 — NODE_ENV=production (its own deploy, deliberately last)

Confirm from the logs that nothing required is missing, then uncomment the `environment:`
block in `docker-compose.prod.yml` and deploy. It flips `envValidation.js` from *warn* to
`process.exit(1)`; doing it before the env is proven complete converts a degraded backend
into a crash-loop on both boxes. CORS is unaffected — the permissive branch keys off
`'development'`, not the absence of a value.

### Step 6 — automation

```bash
./setup.sh eventbridge              # config-version change → rolling reload
./setup.sh association --check      # drift correction, REPORT-ONLY first
```

Run the association in `--check` for a week and confirm it logs `IN SYNC` every time.
Only then switch it to converge: `./setup.sh association ''`.

Finally, alarm on half-capacity — with `MaxErrors: 0` a failed instance-1 rollout correctly
leaves you at one instance, but that is *quiet*:

```bash
aws cloudwatch put-metric-alarm --alarm-name parkfinder-prod-healthy-hosts \
  --metric-name HealthyHostCount --namespace AWS/ApplicationELB \
  --statistic Minimum --period 60 --evaluation-periods 3 \
  --threshold 2 --comparison-operator LessThanThreshold \
  --dimensions Name=TargetGroup,Value=<tg-suffix> Name=LoadBalancer,Value=<lb-suffix>
```

---

## Day-to-day

### Changing a secret or any backend config

```bash
aws ssm put-parameter --name /parkfinder/prod/env-main \
  --value file://newenv.txt --type SecureString --overwrite --region ap-south-1

cd deploy/aws && ./setup.sh bump      # bump config-version LAST — this is the trigger
./setup.sh status
```

**Always bump `config-version` last, once, after all parameter edits.** That is the whole
concurrency design: secrets live in two parameters, so a rotation is two writes. If
EventBridge watched those directly, one rotation would raise two events, start two
rollouts, and they could drain both instances at once — and a rollout could fire *between*
the two writes and deploy a torn pair (new `env-main`, old `firebase-key`).

No image is rebuilt. No ECR push. No git involved.

### What happens, exactly

**You change `/parkfinder/prod/env-main`** → nothing yet. You bump `config-version` →
EventBridge fires → the rollout starts, debounces 90s, refuses if another rollout is running
→ instance 1: peer confirmed healthy → deregistered and drained → peer re-verified →
`parkfinder-deploy.sh` fetches all three parameters in one call, sees a new
`CONFIG_VERSION`, assembles/validates/atomically installs the tmpfs env file → `compose up
-d --wait` recreates **only the backend** (the label changed, so the compose config hash
changed; the frontend image is unchanged, so nginx keeps serving and re-resolves the new
backend IP within 10s) → `/health/ready` must pass both directly and through nginx →
re-registered, waits healthy → instance 2 repeats. If instance 1 fails: its env rolls back
on that box, the version is recorded in `/var/lib/parkfinder/failed-versions`, `MaxErrors: 0`
aborts, instance 2 keeps serving the old config, and the `HealthyHostCount` alarm fires.

**You change `/parkfinder/prod/firebase-key`** → identical path. The `FIREBASE_*` values
build the service account at module load in `backend/utils/firebase.js`. A malformed key now
surfaces as a Firebase credential error rather than the old unguarded-`.replace()`
`TypeError`, so `/health/ready` is what catches it — which is exactly why that endpoint had
to exist first. The `\n` handling is unchanged: same parameter text, same `env_file` parser,
same `.replace()`.

**You push backend or frontend source to `prod`** → CI builds and pushes **both** images
tagged with the commit SHA, writes that SHA to `/parkfinder/prod/image-tag`, ships the
artifacts, and converges — rolling, health-gated, same as above. The job fails if the
rollout fails.

> A `VITE_*` change **always requires a rebuild** — Vite inlines those into the bundle at
> build time. The "config change without a rebuild" guarantee covers **backend** config only.
> `deploy/frontend-build.env` holds those values; they are public by construction.

### How a stale container is prevented

Four independent layers:

1. **The `com.parkfinder.config-version` label** carries the SSM parameter versions. Changing
   it changes the compose config hash, forcing a recreate. Chosen over relying on compose
   noticing `env_file` *content* changes — that behaviour has regressed across compose v2
   minors, and its failure mode is silent (deploy reports success, container keeps the old
   secrets).
2. **`parkfinder-deploy.sh` compares that label explicitly** and is the authority on
   no-op vs converge.
3. **EventBridge** reacts within ~2 minutes.
4. **The 30-minute association and the boot-time systemd unit** catch missed events and
   reboots. This matters: `env_file` is read at container-*create* time and baked into
   `Config.Env`, so `restart: always` resurrects a rebooted container with its **old**
   environment. The systemd unit reconverges at boot; the association is the backstop.

---

## Verification — without printing secrets

```bash
# Which config is this container actually on? (non-secret label)
docker inspect -f '{{index .Config.Labels "com.parkfinder.config-version"}}' parkfinder_backend_prod

# Fingerprint individual values without revealing them
docker exec parkfinder_backend_prod node -e "
const c=require('crypto');
for (const k of ['MONGODB_URI','JWT_SECRET','RAZORPAY_KEY_SECRET','FIREBASE_PRIVATE_KEY'])
  console.log(k.padEnd(24), process.env[k] ? c.createHash('sha256').update(process.env[k]).digest('hex').slice(0,8) : 'MISSING');"

# Names only, never values
docker exec parkfinder_backend_prod printenv | cut -d= -f1 | sort

docker inspect -f '{{.State.StartedAt}}' parkfinder_backend_prod   # proves recreation
curl -fsS localhost/api/health/ready                                # deep gate through nginx
/opt/parkfinder/parkfinder-deploy.sh --check                        # drift, changes nothing
```

**Never** run bare `docker inspect parkfinder_backend_prod` — it dumps `.Config.Env` in full.
Never run bare `printenv`. Always `--format` / `cut`.

### End-to-end test of the whole loop

Add a harmless key (`DEPLOY_CANARY=1`) to `env-main`, `./setup.sh bump`, then watch: the
EventBridge invocation → the automation execution → per-instance output → the label changing
on instance 1 then instance 2 → `HealthyHostCount` staying at 2 throughout → the canary
appearing in `printenv | cut -d= -f1`. Remove it the same way.

---

## Rollback

**Bad config.** Parameter Store keeps every version:

```bash
aws ssm get-parameter --name "/parkfinder/prod/env-main:<oldversion>" --with-decryption \
  --query Parameter.Value --output text > /tmp/rollback.env
aws ssm put-parameter --name /parkfinder/prod/env-main \
  --value file:///tmp/rollback.env --type SecureString --overwrite
shred -u /tmp/rollback.env
cd deploy/aws && ./setup.sh bump
```

Immediate, single box: `sudo /opt/parkfinder/parkfinder-deploy.sh --force`.
`--force` is also how you re-apply a version that is recorded in
`/var/lib/parkfinder/failed-versions`.

**Bad image.** Images are immutable per-SHA, so this is instant and needs no rebuild:

```bash
aws ssm put-parameter --name /parkfinder/prod/image-tag --value <old-sha> \
  --type String --overwrite --region ap-south-1
cd deploy/aws && ./setup.sh rollout
```

**The whole migration.** The git checkout stays on the boxes for a month; reverting the
workflow file restores the previous behaviour exactly.

---

## Security

**The unavoidable exposure — read this.** Whatever sets container environment variables —
`env_file`, `environment:`, `docker run -e` — Docker persists them **in plaintext on the EBS
volume** at `/var/lib/docker/containers/<id>/config.v2.json`, and they are readable via
`docker inspect` and `/proc/<pid>/environ`. Removing the persistent `backend/.env` is a real
improvement, but **"secrets never touch disk" is not true and cannot be made true using
environment variables.** If a compliance requirement demands it, this design does not satisfy
it; the only fix is fetching inside the container (an entrypoint using the AWS SDK, keeping
secrets in process memory), which was rejected here because it adds an SDK dependency to the
image and makes every container restart depend on SSM being reachable.

What this design *does* guarantee:

- No secrets in git, the Dockerfile, ECR image layers, workflow YAML, or any persistent file.
- `/run` is tmpfs (RAM) on Ubuntu, so the assembled env never reaches EBS and is gone on reboot.
- CI cannot read any SecureString parameter — the GitHub Actions policy grants
  `ssm:PutParameter` on `image-tag` only.
- The env file is `0640 root:docker`, not `0600 root`: 0600 forces `sudo` for every operator
  compose command, and people route around that.
- `parkfinder-deploy.sh` never echoes a fetched value and never enables `set -x` past the
  fetch — SSM command output is captured by GitHub Actions and CloudWatch.
- Secrets reach the parser on **stdin**, never in argv: `/proc/<pid>/cmdline` is world-readable.

**Verify once, on a box, before trusting the migration** — confirm compose-go does not mangle
a `$` inside a secret. This is a pre-existing risk, not one this change introduces:

```bash
docker exec parkfinder_backend_prod printenv MONGODB_URI | sha256sum
# compare against the source parameter's hash, byte for byte
```

---

## Known issues, not addressed here

Found while doing this work. Each deserves its own PR.

- **`app.set('trust proxy', 1)`** (`backend/index.js`) is off by one for a
  client → ALB → nginx → backend chain, so `req.ip` resolves to the ALB's private IP. The auth
  rate limiter (`max: 20` / 15 min) is therefore a **single global counter for all users** —
  20 login attempts platform-wide per window, and a trivial DoS. Should be `2`, or use an
  explicit `keyGenerator`.
- **No Socket.IO Redis adapter exists.** `index.js` constructs `new Server(...)` with no
  `createAdapter` anywhere in the codebase, so cross-instance emits do not work: a user
  connected to instance A never receives an event emitted from instance B. Socket.IO also
  starts on long-polling, so without target-group stickiness the handshake bounces between
  instances. Rolling deregistration reshuffles this — confirm whether stickiness is on.
- **`/uploads/` is now routed** (it 404'd before, while the DB accumulated `/uploads/<file>`
  URLs), but `uploads_data` is a per-instance local volume, so ~50% of those reads still miss.
  These belong in Cloudinary/S3.
- **Empty `VITE_GOOGLE_CLIENT_ID` / `VITE_BASE_URL` / `VITE_SOCKET_URL`** in production. These
  are reproduced as-is in `deploy/frontend-build.env` so the CI move is a byte-for-byte no-op.
  Fixing them is a functional change and needs its own deploy.
- **Long-lived AWS access keys** in GitHub secrets. Replace with OIDC; it changes only the
  trust policy, not the permissions in `iam-github-actions.json`.

---

## Files

| Path | What it is |
|---|---|
| `deploy/parkfinder-deploy.sh` | The converge script. Installed to `/opt/parkfinder/`. |
| `deploy/parkfinder-config.service` | systemd unit — regenerates the env file at boot. |
| `deploy/frontend-build.env` | Public `VITE_*` build args consumed by CI. |
| `deploy/aws/setup.sh` | Creates/updates every AWS resource. Idempotent. |
| `deploy/aws/ssm-doc-rollout.yml` | Parent automation: single-flight, debounce, per-instance. |
| `deploy/aws/ssm-doc-instance-rollout.yml` | Per-instance: ALB drain → converge → gate → restore. |
| `deploy/aws/iam-*.json` | Least-privilege policies, one per identity. |
| `docker-compose.prod.yml` | Shipped to `/opt/parkfinder/docker-compose.yml`. |
| `.github/workflows/deploy.yml` | Builds both images, publishes the tag, triggers the rollout. |
