#!/usr/bin/env bash
# Runs in GitHub Actions (deploy job). Sends one SSM Run Command to EVERY EC2 in
# the ASG (targeted by tag) telling it to sync the compose file from git and pull
# + run the new ECR image tag, then waits for all instances to finish and fails
# the build if any instance's deploy failed.
#
# Needs (from the workflow env): IMAGE_TAG, ECR_REGISTRY, AWS_REGION,
# SSM_TARGET_TAG_KEY, SSM_TARGET_TAG_VALUE, APP_DIR. AWS creds come from the
# OIDC role assumed earlier in the job.
set -euo pipefail

: "${IMAGE_TAG:?}"
: "${ECR_REGISTRY:?}"
: "${AWS_REGION:?}"
: "${SSM_TARGET_TAG_KEY:?}"
: "${SSM_TARGET_TAG_VALUE:?}"
: "${APP_DIR:?}"

echo "🚀 Deploying ${IMAGE_TAG} to instances tagged ${SSM_TARGET_TAG_KEY}=${SSM_TARGET_TAG_VALUE}"

# The commands each instance runs. It refreshes the checkout (for the compose
# file + infra scripts only — the app itself comes from the ECR image), then
# hands off to the on-instance deploy script with the target tag.
cat > /tmp/ssm-params.json <<JSON
{
  "commands": [
    "set -e",
    "cd ${APP_DIR}",
    "git fetch origin --quiet",
    "git reset --hard origin/prod",
    "chmod +x infra/prod-deploy.sh",
    "sudo IMAGE_TAG='${IMAGE_TAG}' ECR_REGISTRY='${ECR_REGISTRY}' AWS_REGION='${AWS_REGION}' ./infra/prod-deploy.sh"
  ],
  "executionTimeout": ["900"]
}
JSON

CMD_ID=$(aws ssm send-command \
  --region "$AWS_REGION" \
  --document-name "AWS-RunShellScript" \
  --comment "Deploy ${IMAGE_TAG}" \
  --targets "Key=tag:${SSM_TARGET_TAG_KEY},Values=${SSM_TARGET_TAG_VALUE}" \
  --max-concurrency "1" \
  --max-errors "0" \
  --parameters file:///tmp/ssm-params.json \
  --query "Command.CommandId" --output text)

echo "SSM CommandId: ${CMD_ID}"
echo "   (--max-concurrency 1 = rolling: one instance at a time, so the ALB always"
echo "    keeps healthy capacity; --max-errors 0 = stop the rollout on the first failure.)"

# Give SSM a moment to register the invocations, then poll to completion.
sleep 8
for _ in $(seq 1 90); do   # up to ~15 min
  MAPPING=$(aws ssm list-command-invocations \
    --region "$AWS_REGION" --command-id "$CMD_ID" \
    --query "CommandInvocations[].{i:InstanceId,s:Status}" --output text || true)

  if [ -z "$MAPPING" ]; then
    echo "…waiting for SSM to register targets"
    sleep 10
    continue
  fi

  echo "---- status ----"
  echo "$MAPPING"

  STATUSES=$(echo "$MAPPING" | awk '{print $2}')
  if echo "$STATUSES" | grep -qE "Pending|InProgress|Delayed"; then
    sleep 10
    continue
  fi

  if echo "$STATUSES" | grep -qE "Failed|Cancelled|TimedOut|Undeliverable|Terminated"; then
    echo "❌ Deployment FAILED on one or more instances. Fetching output…"
    for iid in $(echo "$MAPPING" | awk '{print $1}'); do
      echo "===== ${iid} ====="
      aws ssm get-command-invocation --region "$AWS_REGION" \
        --command-id "$CMD_ID" --instance-id "$iid" \
        --query "StandardErrorContent" --output text || true
    done
    exit 1
  fi

  echo "✅ Deployment succeeded on all targeted instances (${IMAGE_TAG})"
  exit 0
done

echo "❌ Timed out waiting for the SSM rollout to finish"
exit 1
