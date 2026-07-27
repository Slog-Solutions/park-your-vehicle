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
docker-compose.prod.yml  Production (2x EC2, backend pulled from ECR, frontend
                         built on the server — see "Prod pipeline").
```

## Environments

| Env  | Branch | Where it runs                          | How it deploys |
|------|--------|------------------------------------------|----------------|
| local| any    | your machine                              | `docker compose up` |
| dev  | `dev`  | single VPS                                | push to `dev` → GitHub Actions SSH |
| prod | `prod` | 2x EC2 behind an ALB target group         | push to `prod` → GitHub Actions ECR + SSM |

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

Push to `prod`:
1. **Build** — the backend image is built and pushed to ECR
   (`ECR_REPOSITORY_BACKEND`, tags `latest` + `$GITHUB_SHA`). The frontend is
   **not** built here — it's built from source on each EC2 instead (step 3),
   so `VITE_*` values never need to pass through the pipeline.
2. **Deploy** — `aws ssm send-command` runs a script on every instance in
   `EC2_INSTANCE_IDS` (repo variable, comma-separated) that:
   - `git fetch && git reset --hard origin/prod`
   - logs Docker into ECR using the instance's own IAM role
   - reconstructs `backend/.env` from **two** SSM Parameter Store params (see
     "Why two params" below), pulls the backend image, and runs
     `docker compose -f docker-compose.prod.yml build frontend && up -d`
   - waits for both containers to report `healthy`, dumping logs and exiting
     non-zero if they don't
3. **Verify** — the job polls `get-command-invocation` per instance and fails
   loudly (with stdout/stderr) if any instance didn't finish `Success`. Each
   successful run prints `Deployed commit: <sha>` — compare that to the SHA
   you pushed.

> Step 3 is a recent fix. `aws ssm send-command` only confirms the command was
> *delivered* — it says nothing about whether the remote script succeeded. A
> failed `git fetch`/`docker pull`/`compose up` used to leave the Actions job
> green while the EC2s kept serving whatever was already running. **If you see
> "prod isn't reflecting a change that's on the `prod` branch," this class of
> silent failure is the first thing to rule out** — check the Actions run for
> `deploy.yml` on that push before assuming the code itself is wrong.

**Why two SSM parameters, not one:** `backend/.env` as a whole exceeds the
4,096-character limit of the free/Standard tier of Parameter Store — mostly
because of `FIREBASE_PRIVATE_KEY`. Rather than one param for the whole file,
it's split:
- `/parkfinder/prod/env-main` — every other variable
- `/parkfinder/prod/firebase-key` — just `FIREBASE_PRIVATE_KEY`

`deploy.yml` writes `env-main` to `backend/.env` first, then appends
`FIREBASE_PRIVATE_KEY="..."` from the second param. `backend/utils/firebase.js`
reads the individual `FIREBASE_*` variables exactly as it always has — no code
change needed to keep using free-tier Parameter Store this way. If a future
`.env` addition pushes `env-main` back over 4KB, split off whatever's next
largest the same way, or move to AWS Secrets Manager (64KB limit) instead.

### PR checks — `.github/workflows/pr-check.yml`

Runs on every PR into `dev` or `prod`: `npm ci` for the backend (the exact
command the Dockerfile runs) and a full `vite build` for the frontend with
placeholder env values. Turn on "Require status checks to pass before
merging" in branch protection for `dev`/`prod` and select both jobs — without
that setting this only shows a red X, it doesn't block the merge.

## Secrets

| Where | What lives there |
|---|---|
| GitHub Actions secrets (`prod`) | `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` |
| GitHub Actions variables (`prod`) | `AWS_REGION`, `ECR_REPOSITORY_BACKEND`, `EC2_INSTANCE_IDS` |
| GitHub Actions secrets (`dev`, environment `dev-parkyourvehicle`) | `DEV_VPS_HOST`, `DEV_VPS_USER`, `DEV_VPS_SSH_KEY`, `DEV_VPS_PORT` |
| AWS SSM Parameter Store | `/parkfinder/prod/env-main`, `/parkfinder/prod/firebase-key` (production `backend/.env`, see above) |
| VPS filesystem (not in git) | `backend/.env`, `frontend/.env` for `dev` |

Never commit an env file, a service-account JSON, or a key to this repo — if
one lands in a commit, rotate the credential immediately; a later force-push
or history rewrite does not undo the exposure.

## Working on this repo

- **App code goes through `dev` first.** Don't push feature/bugfix work
  straight to `prod`.
- **Don't hand-edit files on the VPS or an EC2 instance.** Every deploy does
  `git reset --hard`, so a manual edit just gets silently wiped on the next
  push — change it in git instead.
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


  # testjing
