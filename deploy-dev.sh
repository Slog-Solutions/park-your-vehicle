#!/usr/bin/env bash
# Deploys the `dev` branch to this VPS. Run by .github/workflows/deploy-dev.yml
# over SSH after it has already done `git fetch && git reset --hard origin/dev`.
#
# Requires backend/.env (runtime secrets) and frontend/.env (VITE_* build
# args — read via --env-file below, NOT copied into the image; already
# excluded by frontend/.dockerignore) to exist on this VPS. No repo-root
# .env is used. This script does not create secrets, it just builds and runs.
set -euo pipefail
cd "$(dirname "$0")"

# Only one deploy runs at a time on this VPS, whether triggered by the
# GitHub Actions pipeline or run manually — two overlapping `docker compose
# up` calls fight over the same container names and fail with "Conflict...
# name already in use". If someone else holds the lock, this run queues and
# starts right after them instead of racing.
LOCKFILE="/tmp/parkfinder-dev-deploy.lock"
exec 200>"$LOCKFILE"
if ! flock -n 200; then
  echo "⏳ Another deploy is already running on this VPS — waiting for it to finish..."
  flock 200
fi

COMPOSE="docker compose --env-file frontend/.env -f docker-compose.dev.yml"

echo "📥 Building images..."
$COMPOSE build

echo "🚀 Starting containers..."
if ! $COMPOSE up -d --remove-orphans; then
  echo "❌ Failed to start containers. Recent backend logs:"
  docker logs parkfinder_backend_dev_server --tail 80 2>&1 || true
  exit 1
fi

echo "🧹 Pruning old dangling images..."
docker image prune -f >/dev/null 2>&1 || true

echo "⏳ Waiting for containers to become healthy..."
sleep 8

echo "🩺 Health check — nginx (port 1234)..."
curl -fsS http://localhost:1234/health-nginx >/dev/null

echo "🩺 Health check — backend (via nginx /api proxy)..."
curl -fsS http://localhost:1234/api/health >/dev/null

echo "✅ Deploy complete"
$COMPOSE ps
