#!/usr/bin/env bash
# Deploys the `dev` branch to this VPS. Run by .github/workflows/deploy-dev.yml
# over SSH after it has already done `git fetch && git reset --hard origin/dev`.
#
# Requires backend/.env and the VITE_* build-arg vars (see docker-compose.dev.yml
# header) to already exist on this VPS — this script does not create secrets.
set -euo pipefail
cd "$(dirname "$0")"

echo "📥 Building images..."
docker compose -f docker-compose.dev.yml build

echo "🚀 Starting containers..."
docker compose -f docker-compose.dev.yml up -d --remove-orphans

echo "🧹 Pruning old dangling images..."
docker image prune -f >/dev/null 2>&1 || true

echo "⏳ Waiting for containers to become healthy..."
sleep 8

echo "🩺 Health check — nginx..."
curl -fsS http://localhost/health-nginx >/dev/null

echo "🩺 Health check — backend (via nginx /api proxy)..."
curl -fsS http://localhost/api/health >/dev/null

echo "✅ Deploy complete"
docker compose -f docker-compose.dev.yml ps
