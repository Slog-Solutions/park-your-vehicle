# ParkYourVehicle

Parking discovery, booking, and payments platform. Node/Express (ESM) + MongoDB +
Redis backend, React/Vite frontend, Razorpay for payments, Socket.IO for
real-time slot/booking updates, Firebase/OneSignal for push notifications.

## Repo layout

```
backend/    Express API (ESM). Booking/payment state machine, cron jobs, sockets.
frontend/   Buyer/seller web app (React + Vite + TypeScript).
captain/    Separate driver-side web app (React + Vite). Deployed independently
            on Vercel — not part of the Docker/EC2 pipeline below.
docs/       Architecture write-ups that don't belong in code comments.
.github/workflows/   CI/CD — see "Pipelines" below.
docker-compose.yml       Local development (hot reload, Vite dev server).
docker-compose.dev.yml   Dev VPS (single box, builds on the server).
docker-compose.prod.yml  Production (2x EC2, BOTH images pulled from ECR —
                         see "Prod pipeline" and deploy/README.md).
deploy/     Everything the production deploy needs: the on-instance converge
            script, the systemd unit, and the AWS resources (SSM Automation
            documents, IAM policies, setup.sh). Start at deploy/README.md.
```

## Environments

| Env  | Branch | Where it runs                          | How it deploys |
|------|--------|------------------------------------------|----------------|
| local| any    | your machine                              | `docker compose up` |
| dev  | `dev`  | single VPS                                | push to `dev` → GitHub Actions SSH |
| prod | `prod` | 2x EC2 behind an ALB target group         | push to `prod` → GitHub Actions → ECR → rolling SSM converge |

**`prod` must never silently diverge from `dev`.** App code (backend/frontend)
lands on `dev` first, gets tested there, then reaches `prod`. CI/CD config that
is genuinely prod-only (the files under `.github/workflows/deploy.yml`,
`docker-compose.prod.yml`, etc.) can be committed directly on `prod` — but if
you do that, cherry-pick it onto `dev` too right after so the branches stay
fast-forwardable from one another. Run this before trusting either branch:

```bash
git fetch origin
git merge-base --is-ancestor origin/dev origin/prod && echo "dev is behind/even with prod (expected)"
git log --oneline origin/prod..origin/dev   # should be EMPTY — anything here means dev has work prod doesn't
```

## Local development

```bash
docker compose up          # backend :5000, frontend (Vite HMR) :5173, redis :6379
```

Requires `backend/.env` and `frontend/.env` — **never** a root `.env`. Every
compose file in this repo follows that split; see each file's header comment
for exactly which vars it needs.

## Pipelines

### `dev` — `.github/workflows/deploy-dev.yml`

Push to `dev` → SSH (`appleboy/ssh-action`) onto the VPS → `git reset --hard
origin/dev` → `./deploy-dev.sh`, which:
1. Takes a `flock` lock (a manual run and a pipeline run overlapping used to
   fight over container names — this serializes them instead of racing).
2. `docker compose --env-file frontend/.env -f docker-compose.dev.yml build && up -d`
3. Curls `/health-nginx` and `/api/health` before declaring success.

The whole thing runs with `set -euo pipefail` end-to-end (SSH step included),
so a failure anywhere genuinely fails the Actions job. Use `./dc-dev.sh <cmd>`
for ad-hoc debugging on the VPS (it's just the same compose invocation without
re-deploying).

### `prod` — `.github/workflows/deploy.yml`

**Full detail lives in [deploy/README.md](deploy/README.md)** — architecture, cutover
order, verification, and rollback. Summary:

Push to `prod`:
1. **Build** — **both** images are built and pushed to ECR, each tagged
   `latest` + `$GITHUB_SHA`. The frontend's public `VITE_*` build args come
   from `deploy/frontend-build.env`.
2. **Declare** — the commit SHA is written to `/parkfinder/prod/image-tag`.
   That parameter, not the workflow, is what production converges toward, so
   every trigger (CI, an EventBridge parameter-change event, the drift
   association, an operator) agrees on what should be running.
3. **Deploy** — `aws ssm send-command` with `--max-concurrency 1 --max-errors 0`
   ships three non-secret files to `/opt/parkfinder/` and runs the converge
   script, **one instance at a time**. If instance 1 fails its health gate,
   instance 2 is never touched and keeps serving the previous version.

The instances hold **no git checkout, no source, no node and no npm** — they
pull two images and run them.

**No persistent env file.** The converge script fetches the two SecureString
parameters in a single call, validates the assembled result, and writes it to
`/run/parkfinder/backend.env` — tmpfs, i.e. RAM, wiped on reboot. There is no
persistent `backend/.env` in production. Compose reads it via `env_file`, so the
backend still gets every variable through `process.env` exactly as before.

> Be precise about what this buys: the *file* never reaches EBS, but Docker
> persists every container's environment to
> `/var/lib/docker/containers/<id>/config.v2.json` regardless of how it was
> supplied, and `docker inspect` shows it. That is true of `env_file`,
> `environment:` and `docker run -e` alike. See
> [deploy/README.md](deploy/README.md#security).

**Changing a secret does not rebuild anything.** Edit the parameter, then bump
`/parkfinder/prod/config-version` last — an EventBridge rule watches that one
parameter and starts a rolling, health-gated reload. See
[deploy/README.md](deploy/README.md#day-to-day).

> A `VITE_*` change is the exception: Vite inlines those into the browser bundle
> at build time, so changing one always requires a rebuild and a push.

**Why two SSM parameters, not one:** the assembled config exceeds the
4,096-character limit of the Standard tier of Parameter Store — mostly because
of `FIREBASE_PRIVATE_KEY`. So it is split:
- `/parkfinder/prod/env-main` — every other variable
- `/parkfinder/prod/firebase-key` — just `FIREBASE_PRIVATE_KEY`

They are fetched in **one** `get-parameters` call so a rotation can never deploy
a torn pair (new `env-main` with the old `firebase-key`). `backend/utils/firebase.js`
reads the individual `FIREBASE_*` variables exactly as it always has. If a future
addition pushes `env-main` back over 4KB, split off whatever is next largest the
same way, or move to Secrets Manager (64KB limit).

### CI checks — `.github/workflows/ci.yml`

Runs on every PR into `dev` or `prod`, on feature branch pushes, on version tags/releases, and as a pre-deploy gate before `deploy-dev.yml` and `deploy.yml`: runs `npm ci` + `npm audit` + Vitest unit/integration tests and coverage for backend and frontend, builds `frontend/` and `captain/`, and runs Playwright E2E tests. Turn on "Require status checks to pass before merging" in branch protection for `dev`/`prod` and select the `✅ CI Pass` job — without that setting this only shows a red X, it doesn't block the merge.

## Secrets

| Where | What lives there |
|---|---|
| GitHub Actions secrets (`prod`) | `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` |
| GitHub Actions variables (`prod`) | `AWS_REGION`, `ECR_REPOSITORY_BACKEND`, `ECR_REPOSITORY_FRONTEND`, `EC2_INSTANCE_IDS` |
| GitHub Actions secrets (`dev`, environment `dev-parkyourvehicle`) | `DEV_VPS_HOST`, `DEV_VPS_USER`, `DEV_VPS_SSH_KEY`, `DEV_VPS_PORT`, `DEV_VPS_DEPLOY_PATH` |
| AWS SSM Parameter Store | `/parkfinder/prod/env-main`, `/parkfinder/prod/firebase-key` (SecureString — the production backend env, materialised to tmpfs at deploy time, never to disk); `/parkfinder/prod/image-tag`, `/parkfinder/prod/config-version` (String, non-secret) |
| VPS filesystem (not in git) | `backend/.env`, `frontend/.env` — **dev only**. Production has no persistent env file. |

Never commit an env file, a service-account JSON, or a key to this repo — if
one lands in a commit, rotate the credential immediately; a later force-push
or history rewrite does not undo the exposure.

## Working on this repo

- **App code goes through `dev` first.** Don't push feature/bugfix work
  straight to `prod`.
- **Don't hand-edit files on the VPS or an EC2 instance.** On the dev VPS every
  deploy does `git reset --hard`. On the production EC2s there is no checkout at
  all: `/opt/parkfinder/` is overwritten from git on every deploy, and the
  containers are rebuilt from ECR images. Either way a manual edit is silently
  discarded — change it in git instead.
- **Payment/booking code is money-critical.** Anything under
  `backend/routes/payment.js`, `backend/controllers/booking.js`,
  `backend/models/Booking.js`, `backend/config/timings.js`, or
  `backend/cronjob.js` should not change without a verified repro — read
  [`docs/PAYMENT-ARCHITECTURE.md`](docs/PAYMENT-ARCHITECTURE.md) first for the
  reliability model (webhook as source of truth, idempotent confirmation,
  reconciler safety net). A plausible-sounding fix that isn't verified against
  the actual bug has already caused real harm here before — verify, then fix.
- **After a `prod` push, confirm the deploy actually landed** (see
  "Verify" above) instead of trusting a green checkmark alone.
- **Keep `dev` and `prod` fast-forwardable.** If they diverge, everything in
  this document about "push to X deploys Y" stops being reliably true.


 
