#!/usr/bin/env bash
# Deploys the current checkout to production. Same shape as deploy-dev.sh —
# run this by hand over SSH after a `git pull`. No CI, no ECR, no Parameter
# Store: just build the images here and run them.
#
# Requires backend/.env (runtime secrets — real Mongo/JWT/Razorpay LIVE keys)
# to exist on this box. No repo-root .env is used. This script does not
# create secrets, it just builds and runs.
#
# HTTPS: nginx auto-picks https.conf when the cert exists on the host
# (/etc/letsencrypt), else http-only.conf — so a deploy never fails on a
# missing cert. Issue/renew the cert with ./ssl-cert.sh (webroot, cron 12h);
# see deploy/nginx/BOOTSTRAP.md.
set -euo pipefail
cd "$(dirname "$0")"

# Only one deploy runs at a time — two overlapping `docker compose up` calls
# fight over the same container names and fail with "Conflict... name
# already in use".
LOCKFILE="/tmp/parkfinder-prod-deploy.lock"
exec 200>"$LOCKFILE"
if ! flock -n 200; then
  echo "⏳ Another deploy is already running — waiting for it to finish..."
  flock 200
fi

# Tag Sentry releases with a project-prefixed git SHA unless already set
if [ -z "${SENTRY_RELEASE:-}" ]; then
  GIT_SHA="$(git rev-parse --short=12 HEAD 2>/dev/null || true)"
  if [ -n "$GIT_SHA" ]; then
    export SENTRY_RELEASE="park-your-vehicle-backend@${GIT_SHA}"
  fi
fi

COMPOSE="docker compose --env-file deploy/frontend-build.env -f docker-compose.prod.yml"

echo "📥 Building images..."
$COMPOSE build

echo "🚀 Starting containers..."
$COMPOSE up -d --remove-orphans

echo "🧹 Pruning old dangling images..."
docker image prune -f >/dev/null 2>&1 || true

echo "⏳ Waiting for containers to become healthy..."
sleep 8

$COMPOSE ps

echo "🩺 Health check — backend (via frontend's own /api proxy, inside the frontend container)..."
# X-Forwarded-Proto: https mirrors what the edge nginx sends for real traffic;
# without it the backend's production HTTPS redirect (backend/server.js)
# answers 301 -> https://127.0.0.1/... and wget fails even though all is well.
if docker exec parkfinder_frontend_prod wget -qO- --header 'X-Forwarded-Proto: https' http://127.0.0.1/api/health >/dev/null 2>&1; then
  echo "   ✅ backend OK"
else
  echo "   ❌ backend/frontend did not come up healthy — check: $COMPOSE logs --tail=60"
  exit 1
fi

echo "🩺 Health check — nginx..."
if curl -fsS http://localhost/health-nginx >/dev/null 2>&1; then
  echo "   ✅ nginx OK"
else
  echo "   ❌ nginx did not come up — check: docker logs parkfinder_nginx_prod"
  exit 1
fi

# Informational only — never fails the deploy.
if docker exec parkfinder_nginx_prod grep -q 'listen 443' /etc/nginx/conf.d/app.conf 2>/dev/null; then
  echo "🔒 HTTPS active (https.conf)"
else
  echo "⚠️  No TLS cert yet — nginx is serving HTTP only (http-only.conf)."
  echo "   Issue it once with: LETSENCRYPT_EMAIL=<email> bash ./ssl-cert.sh"
fi

echo "✅ Deploy complete"
