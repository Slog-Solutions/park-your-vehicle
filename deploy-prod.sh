#!/usr/bin/env bash
# Deploys the current checkout to production. Same shape as deploy-dev.sh —
# run this by hand over SSH after a `git pull`. No CI, no ECR, no Parameter
# Store: just build the images here and run them.
#
# Requires backend/.env (runtime secrets — real Mongo/JWT/Razorpay LIVE keys)
# to exist on this box. No repo-root .env is used. This script does not
# create secrets, it just builds and runs.
#
# First time on a fresh box: run this once, then follow
# deploy/nginx/BOOTSTRAP.md to issue the TLS certificate (nginx can't start
# without one — chicken-and-egg on a brand-new box, explained there).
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
if docker exec parkfinder_frontend_prod wget -qO- http://localhost/api/health >/dev/null 2>&1; then
  echo "   ✅ backend OK"
else
  echo "   ❌ backend/frontend did not come up healthy — check: $COMPOSE logs --tail=60"
  exit 1
fi

echo "🩺 Health check — nginx (plain :80, always answers even before a TLS cert exists)..."
if curl -fsS http://localhost/health-nginx >/dev/null 2>&1; then
  echo "   ✅ nginx OK"
  echo "✅ Deploy complete"
else
  echo "   ⚠️  nginx is not answering. If this is a FRESH box with no TLS"
  echo "      cert yet, that's expected — nginx refuses to start without one."
  echo "      Follow deploy/nginx/BOOTSTRAP.md now to issue the cert, then"
  echo "      re-run this script."
  echo "⚠️  Deploy partially complete — backend/frontend are up, nginx is not."
fi
