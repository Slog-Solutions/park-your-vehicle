#!/usr/bin/env bash
# =============================================================================
#  parkfinder-deploy.sh — production convergence for one EC2 instance
#
#  Installed at /opt/parkfinder/parkfinder-deploy.sh next to docker-compose.yml.
#  Authored in git (deploy/parkfinder-deploy.sh); shipped to the box by the
#  GitHub Actions deploy. The instance holds NO git checkout and NO source.
#
#  LEVEL-TRIGGERED, not edge-triggered. It reads the desired state out of SSM
#  Parameter Store and makes this instance match it. It is safe to run at any
#  time, from any trigger, any number of times:
#
#      GitHub Actions  -+
#      EventBridge     -+-> SSM Automation -> this script (MaxConcurrency 1)
#      State Manager   -+
#      an operator, by hand
#
#  Desired state lives entirely in Parameter Store:
#      /parkfinder/prod/env-main      SecureString  backend env, part 1
#      /parkfinder/prod/firebase-key  SecureString  backend env, part 2
#      /parkfinder/prod/image-tag     String        git SHA to run
#  ...plus one non-secret file, /opt/parkfinder/nginx.conf, shipped by the
#  same deploy step. It's not a parameter (it's not a secret and there's
#  nothing to rotate independently of a deploy), but this script treats a
#  change to it as drift too — see "Apply nginx.conf drift" below.
#
#  SINGLE-SERVER. There used to be two instances behind an ALB, and this
#  script deliberately held no elasticloadbalancing:* permission so a
#  compromised app container could never deregister its peer — the SSM
#  Automation document did that drain/restore, in AWS, outside the box. Both
#  the ALB and the second instance are gone; this script now converges the
#  one remaining box directly, with nothing left for an Automation document
#  to orchestrate around it.
#
#  Usage:
#      parkfinder-deploy.sh            converge (no-op if already correct)
#      parkfinder-deploy.sh --check    report drift, change nothing, exit 0
#      parkfinder-deploy.sh --force    converge even if unchanged / known-bad
#
#  SECURITY: never `echo` a fetched value and never enable `set -x` past the
#  fetch — SSM command output is captured by GitHub Actions and CloudWatch.
# =============================================================================
set -euo pipefail

# Pin the compose project. Without this, running from /opt/parkfinder instead of
# the old /home/ubuntu/apps renames the project and compose refuses to adopt the
# existing network, collides on container names and port 80, and silently swaps
# uploads_data for a new empty volume. See docker-compose.prod.yml.
export COMPOSE_PROJECT_NAME=apps

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
COMPOSE_FILE="${COMPOSE_FILE:-$SCRIPT_DIR/docker-compose.yml}"

RUN_DIR=/run/parkfinder                  # tmpfs — never touches the EBS volume
ENV_FILE="$RUN_DIR/backend.env"
ENV_PREV="$RUN_DIR/backend.env.prev"
STATE_DIR=/var/lib/parkfinder            # persistent, non-secret bookkeeping
FAILED_LOG="$STATE_DIR/failed-versions"
LOCK_FILE=/var/lock/parkfinder-deploy.lock

BACKEND_REPO="${ECR_REPOSITORY_BACKEND:-parkyourvehicle-backend}"
FRONTEND_REPO="${ECR_REPOSITORY_FRONTEND:-parkyourvehicle-frontend}"

P_ENV_MAIN=/parkfinder/prod/env-main
P_FIREBASE=/parkfinder/prod/firebase-key
P_IMAGE_TAG=/parkfinder/prod/image-tag

MODE=converge
for arg in "$@"; do
  case "$arg" in
    --check) MODE=check ;;
    --force) MODE=force ;;
    *) echo "FATAL: unknown argument '$arg'" >&2; exit 2 ;;
  esac
done

log() { printf '[%s] %s\n' "$(date -u +%H:%M:%SZ)" "$*"; }
die() { printf '[%s] FATAL: %s\n' "$(date -u +%H:%M:%SZ)" "$*" >&2; exit 1; }

# ── AWS CLI ──────────────────────────────────────────────────────────────────
# SSM Run Command executes as root with a minimal PATH, so /usr/local/bin (where
# AWS CLI v2 installs) is frequently absent. Resolve it rather than assuming.
AWS_BIN="$(command -v aws || true)"
if [ -z "$AWS_BIN" ] && [ -x /usr/local/bin/aws ]; then AWS_BIN=/usr/local/bin/aws; fi
[ -n "$AWS_BIN" ] || die "aws CLI not found (looked on PATH and /usr/local/bin/aws)"

# ── Dependencies ─────────────────────────────────────────────────────────────
# Check up front. Discovering a missing tool halfway through — after the env
# file has already been swapped out from under the running containers — turns
# a clear prerequisite error into a half-converged box.
for dep in docker python3 curl flock mktemp install sha256sum; do
  command -v "$dep" >/dev/null 2>&1 || die "required command '$dep' not found on PATH"
done
# --wait-timeout landed in Compose v2.17. Without it `up -d --wait` can block
# indefinitely on a crash-looping container instead of failing the rollout.
# Strip any leading "v" BEFORE the numeric coercion — awk turns "v2" into 0,
# which would reject the perfectly valid v2.29.1 that some builds report.
docker compose version --short 2>/dev/null | awk -F. '
  { head = $1; sub(/^[vV]/, "", head); major = head + 0; minor = $2 + 0 }
  END { exit !(major > 2 || (major == 2 && minor >= 17)) }' \
  || die "docker compose v2.17+ required (found: $(docker compose version --short 2>/dev/null || echo none))"

resolve_region() {
  if [ -n "${AWS_REGION:-}" ];         then echo "$AWS_REGION"; return; fi
  if [ -n "${AWS_DEFAULT_REGION:-}" ]; then echo "$AWS_DEFAULT_REGION"; return; fi
  # IMDSv2 — EventBridge and State Manager invocations arrive with no env at all.
  local tok region
  tok="$(curl -sS -m 2 -X PUT 'http://169.254.169.254/latest/api/token' \
           -H 'X-aws-ec2-metadata-token-ttl-seconds: 60' 2>/dev/null || true)"
  if [ -n "$tok" ]; then
    region="$(curl -sS -m 2 -H "X-aws-ec2-metadata-token: $tok" \
               'http://169.254.169.254/latest/meta-data/placement/region' 2>/dev/null || true)"
    if [ -n "$region" ]; then echo "$region"; return; fi
  fi
  echo "ap-south-1"
}
REGION="$(resolve_region)"

# ── Serialise against other triggers on THIS box ─────────────────────────────
# -w, not -n: a converge that silently skips and reports success is worse than
# one that fails. Note this is a per-instance lock only; cross-instance safety
# (never draining both boxes at once) is the Automation document's job.
mkdir -p "$(dirname "$LOCK_FILE")"
exec 200>"$LOCK_FILE"
flock -w 300 200 || die "another converge held the lock for over 300s"

mkdir -p "$STATE_DIR"
log "region=$REGION compose=$COMPOSE_FILE mode=$MODE"

ACCOUNT="$("$AWS_BIN" sts get-caller-identity --query Account --output text --region "$REGION")"
[ -n "$ACCOUNT" ] || die "could not resolve AWS account id"
REGISTRY="$ACCOUNT.dkr.ecr.$REGION.amazonaws.com"

# ── Inspect what is running BEFORE changing anything ─────────────────────────
running_label() {
  docker inspect -f '{{index .Config.Labels "com.parkfinder.config-version"}}' \
    parkfinder_backend_prod 2>/dev/null || echo ""
}
running_image() {
  docker inspect -f '{{.Config.Image}}' "$1" 2>/dev/null || echo ""
}

PREV_CONFIG_VERSION="$(running_label)"
CUR_BACKEND_IMAGE="$(running_image parkfinder_backend_prod)"
CUR_FRONTEND_IMAGE="$(running_image parkfinder_frontend_prod)"

# ── Deep readiness gate ──────────────────────────────────────────────────────
# The container healthcheck is /health, which returns 200 unconditionally and
# therefore proves nothing about configuration. /health/ready is the endpoint
# allowed to fail, and it is what decides whether this converge is allowed to
# report success — a failure here rolls this instance back (see rollback()).
gate() {
  # 1. Backend directly — isolates the app from the proxy.
  docker exec parkfinder_backend_prod \
    wget -q -T 5 -O /dev/null http://localhost:5000/health/ready >/dev/null 2>&1 || return 1
  # 2. Through nginx — proves the proxy resolved the NEW backend container IP.
  #    This is the check that catches stale-DNS 502s, which are otherwise
  #    invisible: /health-nginx is a static 200 and stays green while the
  #    entire API is down.
  #
  #    HTTPS, not plain :80 — nginx.conf's port-80 server block 301-redirects
  #    every path except /health-nginx and the ACME challenge to https, and
  #    `curl -fsS` treats a 301 as success without -L (it never follows it,
  #    so it would never actually reach the backend and this check would
  #    silently rubber-stamp a broken proxy forever). -k because the
  #    certificate is issued for the public hostname, not "localhost".
  curl -fsSk -m 5 https://localhost/api/health/ready >/dev/null 2>&1 || return 1
}

# Defined before first use — bash resolves functions at call time, and calling
# this from the compose step below would otherwise be "command not found".
rollback() {
  local why="$1"
  log "GATE FAILED: $why"
  echo "$CONFIG_VERSION" >>"$FAILED_LOG"
  if [ -f "$ENV_PREV" ] && [ -n "$PREV_CONFIG_VERSION" ]; then
    log "rolling back to $PREV_CONFIG_VERSION"
    mv -f "$ENV_PREV" "$ENV_FILE"
    CONFIG_VERSION="$PREV_CONFIG_VERSION" \
    BACKEND_IMAGE="${CUR_BACKEND_IMAGE:-$BACKEND_IMAGE}" \
    FRONTEND_IMAGE="${CUR_FRONTEND_IMAGE:-$FRONTEND_IMAGE}" \
      docker compose -f "$COMPOSE_FILE" up -d --no-build --wait --wait-timeout 150 || true
    if gate; then
      log "rollback succeeded — this instance is serving $PREV_CONFIG_VERSION"
    else
      log "ROLLBACK ALSO FAILED — this instance needs manual attention"
    fi
  else
    log "no previous configuration to roll back to (first converge on this box)"
  fi
  exit 1
}

# ── Fetch desired state — ONE call ───────────────────────────────────────────
# A single get-parameters returns a coherent snapshot. Two separate calls can
# read a torn pair (new env-main + old firebase-key) mid-rotation and deploy an
# inconsistent configuration that nobody ever authored.
log "fetching desired state from Parameter Store"
PARAM_JSON="$("$AWS_BIN" ssm get-parameters \
  --names "$P_ENV_MAIN" "$P_FIREBASE" "$P_IMAGE_TAG" \
  --with-decryption --region "$REGION" --output json)"

install -d -m 0750 "$RUN_DIR"
if getent group docker >/dev/null 2>&1; then chgrp docker "$RUN_DIR" || true; fi

TMP_ENV="$(mktemp "$RUN_DIR/.staging.XXXXXX")"
trap 'rm -f "$TMP_ENV"' EXIT

# Parse + assemble + validate in one pass.
#
# Secrets travel on STDIN, never in argv — /proc/<pid>/cmdline is world-readable,
# so anything passed as an argument is visible to every user on the box. The
# script text itself is not secret, so `python3 -c` is fine. python3 ships with
# Ubuntu; this deliberately avoids depending on jq, which does not.
META="$(printf '%s' "$PARAM_JSON" | python3 -c "$(cat <<'PYEOF'
import json, os, sys

out_path = sys.argv[1]
names = sys.argv[2:]
doc = json.load(sys.stdin)

params = {p["Name"]: p for p in doc.get("Parameters", [])}
absent = [n for n in names if n not in params]
if absent:
    invalid = ",".join(doc.get("InvalidParameters") or ["-"])
    sys.exit("parameters not found: %s (invalid: %s)" % (", ".join(absent), invalid))

env_main, firebase, image_tag = (params[n] for n in names)

# Reproduce the historical assembly byte-for-byte: env-main, a blank separator
# line, then the firebase key. Strip CR — these values are authored from Windows
# and a trailing \r silently becomes part of every value (a MONGODB_URI ending
# in CR fails in a thoroughly confusing way).
body = (env_main["Value"].replace("\r", "").rstrip("\n")
        + "\n\n"
        + firebase["Value"].replace("\r", "").rstrip("\n")
        + "\n")

# Validate BEFORE anything touches a container. The backend answers /health with
# 200 even with a completely empty environment, so a truncated or partial fetch
# would otherwise deploy green and break silently.
keys = set()
for line in body.splitlines():
    stripped = line.strip()
    if not stripped or stripped.startswith("#") or "=" not in stripped:
        continue
    keys.add(stripped.split("=", 1)[0].strip())

required = ["MONGODB_URI", "JWT_SECRET", "FIREBASE_PRIVATE_KEY", "RAZORPAY_KEY_SECRET"]
missing = [k for k in required if k not in keys]
if missing:
    sys.exit("assembled config missing required keys: " + ", ".join(missing))
if len(body) < 2000:
    sys.exit("assembled config implausibly small (%d bytes) - refusing" % len(body))
if len(keys) < 30:
    sys.exit("assembled config has only %d keys, expected ~60 - refusing" % len(keys))
if "\r" in body:
    sys.exit("carriage returns survived stripping - refusing")

fd = os.open(out_path, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o640)
with os.fdopen(fd, "w", newline="") as fh:
    fh.write(body)

# Only NON-SECRET metadata goes to stdout: parameter VERSION numbers and the
# image tag. Never a value.
sys.stdout.write("CONFIG_VERSION=env-main:v%s,firebase-key:v%s\n"
                 % (env_main["Version"], firebase["Version"]))
sys.stdout.write("IMAGE_TAG=%s\n" % image_tag["Value"].strip())
sys.stdout.write("KEY_COUNT=%d\n" % len(keys))
PYEOF
)" "$TMP_ENV" "$P_ENV_MAIN" "$P_FIREBASE" "$P_IMAGE_TAG")" \
  || die "could not assemble configuration (see message above)"

eval "$META"                              # CONFIG_VERSION, IMAGE_TAG, KEY_COUNT
[ -n "${CONFIG_VERSION:-}" ] || die "CONFIG_VERSION not resolved"
[ -n "${IMAGE_TAG:-}" ]     || die "IMAGE_TAG not resolved (is $P_IMAGE_TAG set?)"

BACKEND_IMAGE="$REGISTRY/$BACKEND_REPO:$IMAGE_TAG"
FRONTEND_IMAGE="$REGISTRY/$FRONTEND_REPO:$IMAGE_TAG"

# ── nginx.conf drift ─────────────────────────────────────────────────────────
# nginx.conf is a bind mount (/opt/parkfinder/nginx.conf), not baked into an
# image, so it never changes CUR_*_IMAGE or the config-version label above —
# compose has no way to notice it changed on its own. Track it by hash so an
# nginx-only edit still counts as drift instead of silently never converging
# until some unrelated image bump happens to touch the nginx service too.
NGINX_CONF_FILE="$SCRIPT_DIR/nginx.conf"
NGINX_HASH_FILE="$STATE_DIR/nginx-conf.sha256"
NGINX_CHANGED=no
if [ -f "$NGINX_CONF_FILE" ]; then
  NEW_NGINX_HASH="$(sha256sum "$NGINX_CONF_FILE" | awk '{print $1}')"
  OLD_NGINX_HASH="$(cat "$NGINX_HASH_FILE" 2>/dev/null || true)"
  [ "$NEW_NGINX_HASH" = "$OLD_NGINX_HASH" ] || NGINX_CHANGED=yes
fi

log "desired: $CONFIG_VERSION image=$IMAGE_TAG keys=$KEY_COUNT"
log "running: ${PREV_CONFIG_VERSION:-<none>} backend=${CUR_BACKEND_IMAGE:-<none>} frontend=${CUR_FRONTEND_IMAGE:-<none>}"

IN_SYNC=no
if [ "$PREV_CONFIG_VERSION" = "$CONFIG_VERSION" ] \
   && [ "$CUR_BACKEND_IMAGE"  = "$BACKEND_IMAGE" ] \
   && [ "$CUR_FRONTEND_IMAGE" = "$FRONTEND_IMAGE" ] \
   && [ "$NGINX_CHANGED" = no ]; then
  IN_SYNC=yes
fi

if [ "$MODE" = check ]; then
  if [ "$IN_SYNC" = yes ]; then
    log "IN SYNC — a converge would take no action"
  else
    [ "$NGINX_CHANGED" = yes ] && log "DRIFT — nginx.conf changed, a converge would reload nginx"
    [ "$PREV_CONFIG_VERSION" = "$CONFIG_VERSION" ] && [ "$CUR_BACKEND_IMAGE" = "$BACKEND_IMAGE" ] && [ "$CUR_FRONTEND_IMAGE" = "$FRONTEND_IMAGE" ] \
      || log "DRIFT — a converge would recreate containers"
  fi
  exit 0
fi

# The explicit no-op path. This is what makes the 30-minute State Manager
# association safe: without it, a converge that is not perfectly idempotent
# becomes a scheduled outage generator restarting both backends twice an hour.
# Owned here rather than delegated to compose's config-hash, whose treatment of
# env_file content has changed across compose v2 releases.
if [ "$IN_SYNC" = yes ] && [ "$MODE" != force ]; then
  log "already converged — nothing to do"
  exit 0
fi

# Refuse to re-apply a configuration that already failed here. Without this the
# instance-local rollback below fights the 30-minute association forever: roll
# back, get re-converged onto the same bad parameter, roll back again, silently.
if [ "$MODE" != force ] && [ -f "$FAILED_LOG" ] && grep -qxF "$CONFIG_VERSION" "$FAILED_LOG"; then
  die "$CONFIG_VERSION previously failed on this instance. Fix the parameter, or re-run with --force."
fi

# ── Install the env file: staged → validated → atomic rename ─────────────────
# Never `aws ssm get-parameter > $ENV_FILE`: the shell truncates the target to
# zero bytes BEFORE the fetch runs, so a failed call destroys the good config.
#
# 0640 root:docker, not 0600 root — 0600 forces sudo for every operator compose
# command, and people route around that.
chmod 0640 "$TMP_ENV"
if getent group docker >/dev/null 2>&1; then chgrp docker "$TMP_ENV" || true; fi
if [ -f "$ENV_FILE" ]; then cp -a "$ENV_FILE" "$ENV_PREV"; fi
mv -f "$TMP_ENV" "$ENV_FILE"
trap - EXIT
log "installed $ENV_FILE ($(wc -c <"$ENV_FILE") bytes, tmpfs)"

# ── Pull the exact images ────────────────────────────────────────────────────
# Re-login every run. The docker credential from `ecr get-login-password`
# expires after 12h, so a 30-minute association that only occasionally needs to
# pull would hit a stale login exactly when an image tag actually changed.
log "logging in to $REGISTRY"
"$AWS_BIN" ecr get-login-password --region "$REGION" \
  | docker login --username AWS --password-stdin "$REGISTRY" >/dev/null
docker pull -q "$BACKEND_IMAGE"  >/dev/null || die "cannot pull $BACKEND_IMAGE"
docker pull -q "$FRONTEND_IMAGE" >/dev/null || die "cannot pull $FRONTEND_IMAGE"
log "images pulled"

export BACKEND_IMAGE FRONTEND_IMAGE CONFIG_VERSION

# ── Converge ─────────────────────────────────────────────────────────────────
# `up -d`, never `down` first. Recreate-in-place leaves the frontend serving
# throughout when only the backend changed; `down` guarantees an outage window
# and, if a later step fails, leaves the instance dead.
#
# --no-build is a guard, not a requirement: there are no build: sections left
# and no source on the box, so a build attempt could only ever be a mistake.
log "converging containers"
if ! docker compose -f "$COMPOSE_FILE" up -d --no-build --remove-orphans --wait --wait-timeout 150; then
  log "compose up did not reach healthy — recent logs follow"
  docker compose -f "$COMPOSE_FILE" logs --tail=60 || true
  rollback "compose up failed"
fi

log "waiting for deep readiness"
READY=no
for i in $(seq 1 24); do
  if gate; then READY=yes; log "ready"; break; fi
  sleep 5
done
[ "$READY" = yes ] || rollback "/health/ready did not pass within 120s"

# Assert we validated the container we actually intended to — a concurrent
# converge could otherwise have replaced it underneath this health check, and
# we would attribute its result to the wrong configuration.
FINAL_LABEL="$(running_label)"
[ "$FINAL_LABEL" = "$CONFIG_VERSION" ] \
  || die "post-converge label mismatch: expected $CONFIG_VERSION, container reports ${FINAL_LABEL:-<none>}"

# ── Apply nginx.conf drift ────────────────────────────────────────────────────
# `compose up` above never recreates nginx for a bind-mount content change, so
# if only nginx.conf changed the old config is still what its workers are
# running. Test before reload — a bad edit should leave the last-known-good
# config serving traffic, not take the site down for a typo.
if [ "$NGINX_CHANGED" = yes ]; then
  if docker inspect -f '{{.State.Running}}' parkfinder_nginx_prod >/dev/null 2>&1; then
    log "nginx.conf changed — validating before reload"
    if docker exec parkfinder_nginx_prod nginx -t >/dev/null 2>&1; then
      if docker exec parkfinder_nginx_prod nginx -s reload >/dev/null 2>&1; then
        log "nginx reloaded with new config"
        echo "$NEW_NGINX_HASH" > "$NGINX_HASH_FILE"
      else
        log "WARNING: nginx -s reload failed — /opt/parkfinder/nginx.conf changed but is NOT applied. Reload manually: docker exec parkfinder_nginx_prod nginx -s reload"
      fi
    else
      log "WARNING: new nginx.conf failed 'nginx -t' — NOT reloading, previous config is still what's live. Fix deploy/nginx/nginx.conf and redeploy."
      docker exec parkfinder_nginx_prod nginx -t || true
    fi
  else
    # nginx not up yet at all — e.g. pre-BOOTSTRAP.md on a fresh box, or it's
    # about to be created for the first time by this very `compose up`, in
    # which case it reads the current file on disk on its own first start.
    # Either way there is nothing to reload; record the hash so a later run
    # doesn't re-report drift for a file that was never actually stale.
    log "nginx.conf changed but parkfinder_nginx_prod is not running — nothing to reload (it will read the current file on next start)"
    echo "$NEW_NGINX_HASH" > "$NGINX_HASH_FILE"
  fi
fi

rm -f "$ENV_PREV"

# Bounded, not just dangling: with per-SHA tags arriving for BOTH services on a
# fleet with no ASG to recycle instances, `prune -f` alone never reclaims the
# superseded tagged images and the disk fills.
docker image prune -af --filter until=168h >/dev/null 2>&1 || true

log "CONVERGED: $CONFIG_VERSION image=$IMAGE_TAG"
