#!/usr/bin/env bash
# Deploys the `dev` branch to this VPS. Run by .github/workflows/deploy-dev.yml
# over SSH after it has already done `git fetch && git reset --hard origin/dev`.
#
# Requires backend/.env AND a repo-root .env (for VITE_* build args — see
# docker-compose.dev.yml header) to already exist on this VPS. This script
# does not create secrets, it just builds and runs.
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

echo "🩺 Health check — nginx (port 1234)..."
curl -fsS http://localhost:1234/health-nginx >/dev/null

echo "🩺 Health check — backend (via nginx /api proxy)..."
curl -fsS http://localhost:1234/api/health >/dev/null

echo "✅ Deploy complete"
docker compose -f docker-compose.dev.yml ps
