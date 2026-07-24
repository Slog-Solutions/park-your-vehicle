#!/usr/bin/env bash
# Deploys the `dev` branch to this VPS. Run by .github/workflows/deploy-dev.yml
# over SSH after it has already built+pushed images to GHCR and reset this
# checkout to origin/dev. This script only PULLS images — it never builds.
#
# Expects IMAGE_BASE and IMAGE_TAG to already be exported in the environment
# (the workflow does this). Falls back to sane values for a manual run on the
# VPS itself, e.g.: IMAGE_TAG=dev-abc1234 ./deploy-dev.sh
set -euo pipefail
cd "$(dirname "$0")"

: "${IMAGE_BASE:?IMAGE_BASE is not set — e.g. ghcr.io/slog-solutions/test_park}"
: "${IMAGE_TAG:=dev-latest}"
export IMAGE_BASE IMAGE_TAG

echo "📥 Pulling ${IMAGE_BASE}-{backend,frontend}:${IMAGE_TAG}..."
docker compose -f docker-compose.dev.yml pull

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

echo "✅ Deploy complete — ${IMAGE_TAG}"
docker compose -f docker-compose.dev.yml ps
