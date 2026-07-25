#!/usr/bin/env bash
# ┌───────────────────────────────────────────────────────────────────┐
# │ EC2 Launch Template USER DATA — runs on first boot of every new     │
# │ instance the Auto Scaling Group creates (scale-out or replacement). │
# │ THIS is what makes autoscaling work: a fresh instance installs      │
# │ Docker, checks out the repo, pulls the CURRENT prod image from ECR, │
# │ and starts serving — with no manual deploy and no SSH.              │
# │                                                                     │
# │ Paste this into the Launch Template's "User data" field. Fill in    │
# │ the three placeholders below. Requires the instance to have the     │
# │ EC2 instance role from the runbook (ECR pull + Secrets Manager +    │
# │ SSM). Ubuntu 22.04 AMI assumed (adjust the user for Amazon Linux).  │
# └───────────────────────────────────────────────────────────────────┘
set -euxo pipefail

# ── Fill these in ────────────────────────────────────────────────────
AWS_REGION="ap-south-1"
ECR_REGISTRY="<ACCOUNT_ID>.dkr.ecr.ap-south-1.amazonaws.com"
BACKEND_ENV_SECRET_ID="parkyourvehicle/prod/backend-env"   # AWS Secrets Manager secret holding backend/.env
REPO_URL="https://github.com/Slog-Solutions/park-your-vehicle.git"
APP_DIR="/home/ubuntu/app"
APP_USER="ubuntu"
# ─────────────────────────────────────────────────────────────────────

export DEBIAN_FRONTEND=noninteractive
apt-get update -y
apt-get install -y git curl unzip

# Docker (+ compose plugin)
if ! command -v docker >/dev/null 2>&1; then
  curl -fsSL https://get.docker.com | sh
  usermod -aG docker "$APP_USER"
fi

# AWS CLI v2 (the SSM agent is pre-installed on the Ubuntu/Amazon-Linux AWS AMIs)
if ! command -v aws >/dev/null 2>&1; then
  curl -fsSL "https://awscli.amazonaws.com/awscli-exe-linux-$(uname -m).zip" -o /tmp/awscliv2.zip
  unzip -q /tmp/awscliv2.zip -d /tmp
  /tmp/aws/install
fi

# App checkout on the prod branch
if [ ! -d "$APP_DIR/.git" ]; then
  git clone -b prod "$REPO_URL" "$APP_DIR"
fi
cd "$APP_DIR"
git fetch origin --quiet
git reset --hard origin/prod
chown -R "$APP_USER":"$APP_USER" "$APP_DIR"

# Runtime secrets: write backend/.env from AWS Secrets Manager (the secret's
# plaintext should be the full contents of backend/.env)
aws secretsmanager get-secret-value \
  --region "$AWS_REGION" --secret-id "$BACKEND_ENV_SECRET_ID" \
  --query SecretString --output text > "$APP_DIR/backend/.env"

# ECR login + pull the current prod image and start
aws ecr get-login-password --region "$AWS_REGION" \
  | docker login --username AWS --password-stdin "$ECR_REGISTRY"

export ECR_REGISTRY IMAGE_TAG="prod-latest"
cd "$APP_DIR"
docker compose -f docker-compose.prod.yml pull
docker compose -f docker-compose.prod.yml up -d

echo "user-data bootstrap complete"
