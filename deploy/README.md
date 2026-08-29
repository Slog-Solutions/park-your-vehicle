# Production deployment — ParkFinder

Parameter Store is the source of truth. CI builds immutable per-SHA images. The EC2
instance holds no source code and no persistent secrets, and converges to whatever
Parameter Store — plus one non-secret file, `nginx.conf` — says.

**SINGLE-SERVER.** There used to be two EC2 instances behind an Application Load
Balancer, which terminated HTTPS and rolling-deployed one instance at a time while
the other kept serving. Both the ALB and the second instance have been removed —
one box now. Nginx, running as its own standalone container alongside `backend` and
`frontend`, does what the ALB used to do for HTTPS (via a Let's Encrypt cert it
manages itself through a `certbot` sidecar), in addition to what it always did:
serve the SPA and reverse-proxy to the backend. See `deploy/nginx/`.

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
        │    1. single-flight guard  (refuse a concurrent execution)   │
        │    2. debounce 90s         (collapse a burst of edits)       │
        │    3. converge the single instance via AWS-RunShellScript    │
        └──────────────────────────────────────────────────────────────┘
                                    ▼  on the box, no git / node / npm
   /opt/parkfinder/parkfinder-deploy.sh
     flock ─► ONE get-parameters call (coherent snapshot, --with-decryption)
           ─► short-circuit: label AND nginx.conf hash both already match? exit 0
           ─► assemble → strip CR → validate → atomic mv → /run/parkfinder/backend.env
                                                            (tmpfs / RAM, 0640 root:docker)
           ─► ECR login → pull both images by SHA
           ─► docker compose up -d --no-build --wait     (recreate in place, never `down`)
           ─► deep gate over HTTPS; on failure restore previous env, recreate, mark bad, exit 1
           ─► if nginx.conf changed: `nginx -t` then `nginx -s reload` (skip if test fails)
                                    ▼
     ┌────────────────────────────────────────────────────────────────────┐
     │  nginx (long-lived, holds the TLS cert — NOT recreated by a        │
     │  backend/frontend-only deploy)                                     │
     │    :80  → ACME challenge, else 301 to :443                         │
     │    :443 → TLS (Let's Encrypt via the certbot sidecar) → serves the │
     │           SPA from the frontend_dist volume, proxies /api,         │
     │           /socket.io, /uploads to the backend container            │
     └────────────────────────────────────────────────────────────────────┘
                                    ▼
                 backend container  →  process.env   (application code unchanged)
```

### Data flow — does the app still get everything?

Yes, and by the same mechanism. The container environment is populated from
`env_file`, fed by the same two SecureString parameters, in the same dotenv text.
The path is `/run/parkfinder/backend.env` — tmpfs, never written to EBS.

All ~60 variables the backend reads — `MONGODB_URI`, `JWT_SECRET`, `RAZORPAY_KEY_ID`,
`RAZORPAY_KEY_SECRET`, every `FIREBASE_*`, `EXOTEL_*`, `KWIK_*`, `CLOUDINARY_*`, `SMTP*`,
`REDIS_URL`, … — arrive in `process.env` identically. `dotenv.config()` inside the app
never overrides an already-set variable, so it stays a harmless no-op.

**`env_file` was kept rather than switching to `environment:`** because `env_file` values
are *not* subject to compose `${}` interpolation, while `environment:` values are. With
~60 secrets, a password containing `$` would be silently mangled by the latter.

---

## Cutover — removing the ALB and the second instance

This is the runbook for the migration this repo currently describes: from
two-instances-behind-an-ALB to one instance with nginx terminating TLS itself.
If the ALB and second instance are already gone in AWS (as of this writing they
are), what's left is standing the new nginx/certbot stack up on the one
remaining box and rewiring the AWS side to match.

### Step 1 — DNS and security group, before anything else

`parking.slogsolutions.com` must resolve **directly to the instance's public
IP** now, not to the ALB's DNS name (which no longer exists). Update the A
record and confirm propagation:

```bash
dig +short parking.slogsolutions.com
```

The instance's security group must allow inbound **80 and 443 from
0.0.0.0/0** directly — it likely only allowed those ports from the ALB's
security group before, since the ALB was the only thing that talked to it on
those ports.

### Step 2 — ship the new artifacts

Push to `prod` (or `workflow_dispatch`). This ships the updated
`docker-compose.yml`, `parkfinder-deploy.sh`, and — new — `nginx.conf` to
`/opt/parkfinder/`, then runs `parkfinder-deploy.sh`.

**This first run is expected to fail**, and that's fine: `nginx.conf`'s `:443`
block points `ssl_certificate` at a file that doesn't exist yet on a fresh
box, so nginx can't start, `docker compose up -d --wait` never reaches
healthy, and the script rolls back and exits 1. The artifacts are on disk
regardless — they're written before the script runs — so this failure is
purely "nginx has no cert yet," not a lost deploy.

### Step 3 — bootstrap the TLS certificate (once, by hand)

Follow **`deploy/nginx/BOOTSTRAP.md`** in full. Short version: bring up
`backend`/`frontend`/`certbot` without nginx, start nginx with a throwaway
self-signed cert so it can bind :443 and pass the ACME challenge over :80,
get the real cert from Let's Encrypt via the webroot challenge, then reload.
`certbot` (already running) renews it forever after this with no further
action needed.

### Step 4 — re-run the converge

```bash
sudo /opt/parkfinder/parkfinder-deploy.sh --force
```

nginx can now actually start, so `docker compose up -d --wait` reaches
healthy and the deep gate (now over HTTPS) passes. Verify:

```bash
curl -I https://parking.slogsolutions.com/health-nginx     # 200, valid cert
curl -I https://parking.slogsolutions.com/api/health/ready  # 200, through the proxy
```

### Step 5 — rewire the AWS side

```bash
cd deploy/aws
export AWS_REGION=ap-south-1
export INSTANCE_ID=i-xxxxxxxx        # the one remaining instance

./setup.sh iam          # re-applies the trimmed automation/eventbridge roles
                         # (no more elasticloadbalancing:* anywhere)
./setup.sh documents     # upserts the single parkfinder-prod-rollout document
./setup.sh eventbridge   # rewires the rule's target to the new singular InstanceId shape
```

Delete the now-orphaned per-instance document — `setup.sh` no longer manages
it, since there's no per-instance ALB drain/restore step left to run:

```bash
aws ssm delete-document --name parkfinder-prod-instance-rollout --region ap-south-1
```

If a State Manager association exists from before, it already targets the
right (only) instance ID and needs no change. If you're setting it up fresh,
see Step 6 of the old cutover pattern: `./setup.sh association --check`
first, confirm `IN SYNC` for a while, then `./setup.sh association ''`.

### Step 6 — decommission the old AWS resources

If not already done: delete the ALB, its target group, its listeners, and
the second EC2 instance (and its EBS volumes) in the console or via `aws
elbv2 delete-load-balancer` / `aws ec2 terminate-instances`. Also remove any
CloudWatch alarm that referenced `HealthyHostCount` on the deleted target
group — it has nothing to measure anymore (see "Day-to-day" below for what
replaces it).

---

## Day-to-day

### Changing a secret or any backend config

```bash
aws ssm put-parameter --name /parkfinder/prod/env-main \
  --value file://newenv.txt --type SecureString --overwrite --region ap-south-1

cd deploy/aws && ./setup.sh bump      # bump config-version LAST — this is the trigger
./setup.sh status
```

**Always bump `config-version` last, once, after all parameter edits.** That is the
whole concurrency design: secrets live in two parameters, so a rotation is two writes.
If EventBridge watched those directly, one rotation would raise two events and start
two overlapping converges — and a converge could fire *between* the two writes and
deploy a torn pair (new `env-main`, old `firebase-key`).

No image is rebuilt. No ECR push. No git involved.

### What happens, exactly

**You change `/parkfinder/prod/env-main`** → nothing yet. You bump `config-version` →
EventBridge fires → the rollout starts, debounces 90s, refuses if another execution is
already running → `parkfinder-deploy.sh` fetches all three parameters in one call,
sees a new `CONFIG_VERSION`, assembles/validates/atomically installs the tmpfs env
file → `compose up -d --wait` recreates **only the backend** (the label changed, so
the compose config hash changed; nginx and frontend are unchanged, so nginx keeps
serving and re-resolves the new backend IP within 10s) → the deep gate must pass both
directly against the backend and through nginx over HTTPS. If it fails: the env rolls
back on this box, the version is recorded in `/var/lib/parkfinder/failed-versions`,
and the script exits 1 — the previous config keeps serving.

**You change `/parkfinder/prod/firebase-key`** → identical path. The `FIREBASE_*`
values build the service account at module load in `backend/utils/firebase.js`. A
malformed key surfaces as a Firebase credential error, which the deep gate catches.

**You push backend or frontend source to `prod`** → CI builds and pushes **both**
images tagged with the commit SHA, writes that SHA to `/parkfinder/prod/image-tag`,
ships the artifacts, and converges. The job fails if the converge fails.

**You edit `deploy/nginx/nginx.conf`** → pushed to `prod` like anything else, and
ships to `/opt/parkfinder/nginx.conf` on every deploy regardless of what else
changed. Unlike the backend/frontend images, a bind-mounted config file doesn't
change compose's config hash, so `compose up` alone would never notice it changed —
`parkfinder-deploy.sh` tracks its hash separately (`/var/lib/parkfinder/nginx-conf.sha256`)
and, when it differs, runs `nginx -t` then `nginx -s reload` on the running container
after the rest of the converge succeeds. A syntax error is caught by `nginx -t` and
the reload is skipped — the last-known-good config keeps serving, and the script logs
a warning rather than failing the whole converge (a bad nginx edit shouldn't roll back
an unrelated, correct backend change that happened to land in the same push).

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
2. **`parkfinder-deploy.sh` compares that label (and the nginx.conf hash) explicitly**
   and is the authority on no-op vs converge.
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
curl -fsSk https://localhost/api/health/ready                       # deep gate through nginx
                                                                      # (-k: cert is for the
                                                                      # public hostname, not
                                                                      # "localhost"; plain :80
                                                                      # only 301-redirects here)
/opt/parkfinder/parkfinder-deploy.sh --check                        # drift, changes nothing
```

**Never** run bare `docker inspect parkfinder_backend_prod` — it dumps `.Config.Env` in full.
Never run bare `printenv`. Always `--format` / `cut`.

### End-to-end test of the whole loop

Add a harmless key (`DEPLOY_CANARY=1`) to `env-main`, `./setup.sh bump`, then watch: the
EventBridge invocation → the automation execution → the converge output → the
`com.parkfinder.config-version` label changing → `curl -fsS https://parking.slogsolutions.com/health-nginx`
staying green throughout → the canary appearing in `printenv | cut -d= -f1`. Remove it the
same way.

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

**Bad nginx.conf.** `parkfinder-deploy.sh` already refuses to apply a config that
fails `nginx -t` — the previous config keeps serving automatically, no action needed
beyond fixing `deploy/nginx/nginx.conf` and redeploying. To force a specific known-good
version back immediately without waiting for a redeploy: revert the file in git, push,
or reload by hand on the box (`docker exec parkfinder_nginx_prod nginx -s reload` after
manually restoring a previous `/opt/parkfinder/nginx.conf`).

**The ALB/second-instance removal itself.** Unlike a config or image rollback, this one
isn't a single command — it means recreating AWS resources (a new ALB, target group,
listeners, a second instance) that were deliberately deleted, not just reverting a git
commit. If single-server nginx+certbot turns out to be wrong, treat that as a fresh
migration back, not a rollback: `git revert` the compose/Dockerfile/nginx commits (the
frontend image needs a rebuild either way, since `frontend/Dockerfile` no longer bakes
nginx in), then rebuild the AWS side from `deploy/README.md`'s history.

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
- TLS certs live in the `letsencrypt` named volume, never in git or an image layer; `certbot`
  only ever writes there and to the `certbot_webroot` ACME-challenge volume.

**Verify once, on the box, before trusting a fresh setup** — confirm compose-go does not
mangle a `$` inside a secret. This is a pre-existing risk, not one specific to this design:

```bash
docker exec parkfinder_backend_prod printenv MONGODB_URI | sha256sum
# compare against the source parameter's hash, byte for byte
```

---

## Known issues, not addressed here

Found while doing earlier work on this deploy. Each deserves its own PR.

- **No Socket.IO Redis adapter exists.** `index.js` constructs `new Server(...)` with no
  `createAdapter` anywhere in the codebase. Harmless for correctness on a single instance —
  there's no peer to miss an emit to — but re-adding a second instance later would silently
  reintroduce the original cross-instance bug (a user connected to instance A never receiving
  an event emitted from instance B) unless this is fixed first.
- **`uploads_data` is a container-local volume.** No longer a cross-instance mismatch now
  that there's only one instance, but it still doesn't survive a volume loss. Belongs in
  Cloudinary/S3 regardless.
- **Empty `VITE_GOOGLE_CLIENT_ID` / `VITE_BASE_URL` / `VITE_SOCKET_URL`** in production. These
  are reproduced as-is in `deploy/frontend-build.env` so the CI move is a byte-for-byte no-op.
  Fixing them is a functional change and needs its own deploy.
- **Long-lived AWS access keys** in GitHub secrets. Replace with OIDC; it changes only the
  trust policy, not the permissions in `iam-github-actions.json`.

**Resolved as a side effect of removing the ALB, not by direct fix:**
`app.set('trust proxy', 1)` (`backend/index.js:137`) used to be off by one for the
client → ALB → nginx → backend chain, making the auth rate limiter a single global
counter across every user. The chain is now client → nginx → backend — exactly one
hop — so `trust proxy: 1` is now correct. Worth a deliberate test rather than taking
this on faith (hit the login endpoint enough times from one IP to trip the limiter,
confirm a second IP is unaffected), since nothing here was written to *guarantee* it,
only removed the thing that broke it.

---

## Files

| Path | What it is |
|---|---|
| `deploy/parkfinder-deploy.sh` | The converge script. Installed to `/opt/parkfinder/`. |
| `deploy/parkfinder-config.service` | systemd unit — regenerates the env file at boot. |
| `deploy/frontend-build.env` | Public `VITE_*` build args consumed by CI. |
| `deploy/nginx/nginx.conf` | Standalone nginx config — TLS termination, SPA serving, reverse proxy. Shipped to `/opt/parkfinder/nginx.conf`. |
| `deploy/nginx/BOOTSTRAP.md` | One-time manual TLS cert bootstrap for a fresh box. |
| `deploy/aws/setup.sh` | Creates/updates every AWS resource. Idempotent. |
| `deploy/aws/ssm-doc-rollout.yml` | The one automation document: single-flight, debounce, converge. |
| `deploy/aws/iam-*.json` | Least-privilege policies, one per identity. |
| `docker-compose.prod.yml` | Shipped to `/opt/parkfinder/docker-compose.yml`. Defines `backend`, `frontend` (build-output copier), `nginx`, `certbot`. |
| `.github/workflows/deploy.yml` | Builds both images, publishes the tag, ships all artifacts, triggers the converge. |
