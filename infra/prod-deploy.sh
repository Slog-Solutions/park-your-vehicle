#!/usr/bin/env bash
# Runs ON each production EC2, invoked by SSM Run Command (infra/ssm-deploy.sh).
# Logs in to ECR using the instance's IAM role, pulls the requested image tag,
# and (re)starts the stack via docker-compose.prod.yml. Never builds anything.
#
# Env passed in by the SSM command: IMAGE_TAG, ECR_REGISTRY, AWS_REGION.
# Run as root (the SSM command uses sudo) so docker + the compose file are usable.
set -euo pipefail

: "${IMAGE_TAG:?}"
: "${ECR_REGISTRY:?}"
: "${AWS_REGION:?}"

cd "$(dirname "$0")/.."   # repo root (this script lives in infra/)

echo "🔑 Logging in to ECR (${ECR_REGISTRY})…"
aws ecr get-login-password --region "$AWS_REGION" \
  | docker login --username AWS --password-stdin "$ECR_REGISTRY"

export ECR_REGISTRY IMAGE_TAG

echo "📥 Pulling ${IMAGE_TAG}…"
docker compose -f docker-compose.prod.yml pull

echo "🚀 Starting containers…"
docker compose -f docker-compose.prod.yml up -d --remove-orphans

echo "🧹 Pruning old images…"
docker image prune -f >/dev/null 2>&1 || true

echo "⏳ Waiting for health…"
sleep 8

# Nginx (frontend) liveness + backend via the /api proxy. If either fails, exit
# non-zero so SSM marks this instance Failed and the rollout stops (max-errors 0).
echo "🩺 Health check — nginx…"
curl -fsS http://localhost/health-nginx >/dev/null

echo "🩺 Health check — backend (/api/health via nginx)…"
curl -fsS http://localhost/api/health >/dev/null

echo "✅ Deploy complete on $(hostname): ${IMAGE_TAG}"
docker compose -f docker-compose.prod.yml ps
