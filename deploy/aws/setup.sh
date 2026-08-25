#!/usr/bin/env bash
# =============================================================================
#  setup.sh — create/update the AWS resources the production deploy depends on
#
#  Idempotent: every subcommand can be re-run safely. Nothing here touches
#  running containers; the only subcommands that can cause a rollout are
#  `bump` and `rollout`, and both are explicit.
#
#  Run it from a laptop/CI shell with admin-ish credentials, NOT from the EC2.
#
#  Required environment (or pass inline):
#      TARGET_GROUP_ARN   ALB target group the two instances are registered in
#      INSTANCE_IDS       comma-separated production instance IDs, in rollout order
#  Optional:
#      AWS_REGION         default ap-south-1
#      KMS_KEY_ID         key backing the SecureString parameters
#                         (default: resolved from the aws/ssm alias)
#
#  Usage:
#      ./setup.sh preflight        show what will be used, change nothing
#      ./setup.sh all              ecr + params + iam + documents
#      ./setup.sh eventbridge      wire parameter changes to the rollout
#      ./setup.sh association      30-minute drift correction (report-only first)
#      ./setup.sh bump             trigger a config rollout by bumping config-version
#      ./setup.sh rollout [--check]  run the rollout by hand
#      ./setup.sh status           what is deployed and what is running
# =============================================================================
set -euo pipefail

cd "$(dirname "${BASH_SOURCE[0]}")"

REGION="${AWS_REGION:-ap-south-1}"
ACCOUNT_ID="$(aws sts get-caller-identity --query Account --output text)"

AUTOMATION_ROLE=parkfinder-prod-automation-role
EVENTBRIDGE_ROLE=parkfinder-prod-eventbridge-role
DOC_ROLLOUT=parkfinder-prod-rollout
DOC_INSTANCE=parkfinder-prod-instance-rollout
RULE_NAME=parkfinder-prod-config-changed
ASSOCIATION_NAME=parkfinder-prod-drift-correction

P_PREFIX=/parkfinder/prod

say()  { printf '\n\033[1m== %s\033[0m\n' "$*"; }
info() { printf '   %s\n' "$*"; }
need() { [ -n "${!1:-}" ] || { echo "FATAL: $1 must be set" >&2; exit 1; }; }

# Substitute placeholders into a policy file and emit a temp path.
render() {
  local src="$1" out
  out="$(mktemp)"
  sed -e "s|ACCOUNT_ID|$ACCOUNT_ID|g" \
      -e "s|REGION|$REGION|g" \
      -e "s|TARGET_GROUP_ARN|${TARGET_GROUP_ARN:-*}|g" \
      -e "s|KMS_KEY_ID|${KMS_KEY_ID:-*}|g" \
      "$src" > "$out"
  # IAM rejects unknown top-level keys, so drop the human-readable Comment.
  python3 -c "
import json,sys
p=sys.argv[1]
d=json.load(open(p))
d.pop('Comment',None)
json.dump(d,open(p,'w'),indent=2)
" "$out"
  echo "$out"
}

resolve_kms() {
  if [ -n "${KMS_KEY_ID:-}" ]; then echo "$KMS_KEY_ID"; return; fi
  aws kms describe-key --key-id alias/aws/ssm --region "$REGION" \
    --query 'KeyMetadata.KeyId' --output text 2>/dev/null || echo '*'
}

# ── preflight ────────────────────────────────────────────────────────────────
cmd_preflight() {
  say "Preflight"
  info "account          : $ACCOUNT_ID"
  info "region           : $REGION"
  info "instances        : ${INSTANCE_IDS:-<unset>}"
  info "target group     : ${TARGET_GROUP_ARN:-<unset>}"
  info "kms key for SSM  : $(resolve_kms)"
  echo
  info "Existing parameters:"
  aws ssm describe-parameters --region "$REGION" \
    --parameter-filters "Key=Name,Option=BeginsWith,Values=$P_PREFIX" \
    --query 'Parameters[].[Name,Type,Version]' --output text 2>/dev/null \
    | sed 's/^/     /' || info "     (none / no permission)"
  echo
  info "Existing ECR repositories:"
  aws ecr describe-repositories --region "$REGION" \
    --query 'repositories[?starts_with(repositoryName,`parkyourvehicle`)].repositoryName' \
    --output text 2>/dev/null | tr '\t' '\n' | sed 's/^/     /' || info "     (none)"
  echo
  if [ -n "${TARGET_GROUP_ARN:-}" ]; then
    info "Target group health:"
    aws elbv2 describe-target-health --target-group-arn "$TARGET_GROUP_ARN" --region "$REGION" \
      --query 'TargetHealthDescriptions[].[Target.Id,Target.Port,TargetHealth.State]' \
      --output text | sed 's/^/     /'
    info "Deregistration delay (lower to ~30s or each rolling step costs 5 minutes):"
    aws elbv2 describe-target-group-attributes --target-group-arn "$TARGET_GROUP_ARN" \
      --region "$REGION" \
      --query "Attributes[?Key=='deregistration_delay.timeout_seconds'].Value" \
      --output text | sed 's/^/     /'
    info "Health check path (should be /api/health, NOT a static nginx route):"
    aws elbv2 describe-target-groups --target-group-arns "$TARGET_GROUP_ARN" --region "$REGION" \
      --query 'TargetGroups[0].HealthCheckPath' --output text | sed 's/^/     /'
  fi
}

# ── ecr ──────────────────────────────────────────────────────────────────────
cmd_ecr() {
  say "ECR repositories"
  for repo in parkyourvehicle-backend parkyourvehicle-frontend; do
    if aws ecr describe-repositories --repository-names "$repo" --region "$REGION" >/dev/null 2>&1; then
      info "$repo already exists"
    else
      aws ecr create-repository --repository-name "$repo" --region "$REGION" \
        --image-scanning-configuration scanOnPush=true >/dev/null
      info "$repo created"
    fi
    # Keep the last 30 per-SHA images; without this the registry grows forever.
    aws ecr put-lifecycle-policy --repository-name "$repo" --region "$REGION" \
      --lifecycle-policy-text '{"rules":[{"rulePriority":1,"description":"keep last 30","selection":{"tagStatus":"any","countType":"imageCountMoreThan","countNumber":30},"action":{"type":"expire"}}]}' \
      >/dev/null
  done
}

# ── params ───────────────────────────────────────────────────────────────────
cmd_params() {
  say "Parameter Store"

  # image-tag: the git SHA production should be running. CI overwrites it.
  if aws ssm get-parameter --name "$P_PREFIX/image-tag" --region "$REGION" >/dev/null 2>&1; then
    info "image-tag exists (v$(aws ssm get-parameter --name "$P_PREFIX/image-tag" --region "$REGION" --query Parameter.Version --output text))"
  else
    echo "FATAL: $P_PREFIX/image-tag does not exist yet." >&2
    echo "Seed it with the SHA currently deployed, then re-run:" >&2
    echo "  aws ssm put-parameter --name $P_PREFIX/image-tag --value <git-sha> --type String --region $REGION" >&2
    exit 1
  fi

  # config-version: the SINGLE EventBridge trigger.
  #
  # Secrets live in two parameters, so a rotation is two writes. If EventBridge
  # watched those directly, one rotation would raise two events, start two
  # rollouts, and they could drain both instances. It would also let a rollout
  # fire between the two writes and deploy a torn pair (new env-main, old
  # firebase-key). Watching one dedicated parameter that you bump LAST removes
  # both problems.
  if aws ssm get-parameter --name "$P_PREFIX/config-version" --region "$REGION" >/dev/null 2>&1; then
    info "config-version exists"
  else
    aws ssm put-parameter --name "$P_PREFIX/config-version" --value "1" --type String \
      --description "Bump LAST after editing env-main/firebase-key. This is the rollout trigger." \
      --region "$REGION" >/dev/null
    info "config-version created (=1)"
  fi
}

# ── iam ──────────────────────────────────────────────────────────────────────
cmd_iam() {
  say "IAM roles"
  local kms; kms="$(resolve_kms)"; export KMS_KEY_ID="$kms"

  upsert_role() {
    local role="$1" trust="$2" policy="$3" pname="$4"
    local t p
    t="$(render "$trust")"; p="$(render "$policy")"
    if aws iam get-role --role-name "$role" >/dev/null 2>&1; then
      aws iam update-assume-role-policy --role-name "$role" --policy-document "file://$t" >/dev/null
      info "$role trust policy updated"
    else
      aws iam create-role --role-name "$role" --assume-role-policy-document "file://$t" \
        --description "ParkFinder production deploy" >/dev/null
      info "$role created"
    fi
    aws iam put-role-policy --role-name "$role" --policy-name "$pname" \
      --policy-document "file://$p" >/dev/null
    info "$role inline policy '$pname' applied"
    rm -f "$t" "$p"
  }

  upsert_role "$AUTOMATION_ROLE"  iam-automation-trust.json  iam-automation-role.json  parkfinder-rollout
  upsert_role "$EVENTBRIDGE_ROLE" iam-eventbridge-trust.json iam-eventbridge-role.json parkfinder-trigger

  say "IAM policies you must attach yourself"
  info "EC2 instance role  -> iam-ec2-instance-role.json"
  info "   The instance profile name is not discoverable from here without guessing."
  info "   Find it:  aws ec2 describe-instances --instance-ids <id> \\"
  info "               --query 'Reservations[].Instances[].IamInstanceProfile.Arn' --output text"
  info "   Then:     aws iam put-role-policy --role-name <role> \\"
  info "               --policy-name parkfinder-prod-runtime --policy-document file://<rendered>"
  info ""
  info "GitHub Actions identity -> iam-github-actions.json"
  info "   Rendered copies with ACCOUNT_ID/REGION substituted:"
  local a b
  a="$(render iam-ec2-instance-role.json)"; b="$(render iam-github-actions.json)"
  cp "$a" ./rendered-ec2-instance-role.json; cp "$b" ./rendered-github-actions.json
  rm -f "$a" "$b"
  info "     ./rendered-ec2-instance-role.json"
  info "     ./rendered-github-actions.json   (gitignored)"
}

# ── documents ────────────────────────────────────────────────────────────────
cmd_documents() {
  say "SSM Automation documents"
  upsert_doc() {
    local name="$1" file="$2"
    if aws ssm describe-document --name "$name" --region "$REGION" >/dev/null 2>&1; then
      aws ssm update-document --name "$name" --document-format YAML \
        --content "file://$file" --document-version '$LATEST' --region "$REGION" \
        --query 'DocumentDescription.[Name,DocumentVersion]' --output text 2>/dev/null \
        && info "$name updated" \
        || info "$name unchanged (identical content)"
      aws ssm update-document-default-version --name "$name" --region "$REGION" \
        --document-version "$(aws ssm list-document-versions --name "$name" --region "$REGION" \
          --query 'DocumentVersions[0].DocumentVersion' --output text)" >/dev/null 2>&1 || true
    else
      aws ssm create-document --name "$name" --document-type Automation \
        --document-format YAML --content "file://$file" --region "$REGION" \
        --query 'DocumentDescription.Name' --output text >/dev/null
      info "$name created"
    fi
  }
  # Child first — the parent references it by name.
  upsert_doc "$DOC_INSTANCE" ssm-doc-instance-rollout.yml
  upsert_doc "$DOC_ROLLOUT"  ssm-doc-rollout.yml
}

# ── eventbridge ──────────────────────────────────────────────────────────────
cmd_eventbridge() {
  need INSTANCE_IDS
  say "EventBridge rule"

  # Native Parameter Store -> EventBridge integration. No CloudTrail data events
  # are required, and the parameter VALUE never appears in the event.
  aws events put-rule --name "$RULE_NAME" --region "$REGION" \
    --description "ParkFinder: config-version changed -> rolling production reload" \
    --event-pattern "file://eventbridge-rule-pattern.json" \
    --query RuleArn --output text >/dev/null
  info "rule $RULE_NAME upserted"

  # Build the ARNs in SHELL, not inside the python source. Written as a
  # double-quoted `python3 -c` string, a literal :$DEFAULT would either be eaten
  # by the shell or survive into python as the invalid escape \$DEFAULT — and the
  # resulting rule would point at a document version that does not exist.
  local doc_arn role_arn automation_role_arn targets
  doc_arn="arn:aws:ssm:$REGION:$ACCOUNT_ID:automation-definition/$DOC_ROLLOUT:\$DEFAULT"
  role_arn="arn:aws:iam::$ACCOUNT_ID:role/$EVENTBRIDGE_ROLE"
  automation_role_arn="arn:aws:iam::$ACCOUNT_ID:role/$AUTOMATION_ROLE"
  targets="$(mktemp)"

  python3 - "$INSTANCE_IDS" "${TARGET_GROUP_ARN:-}" "$doc_arn" "$role_arn" "$automation_role_arn" \
    > "$targets" <<'PYEOF'
import json, sys
raw_ids, tg, doc_arn, role_arn, automation_role_arn = sys.argv[1:6]
ids = [s.strip() for s in raw_ids.split(',') if s.strip()]

# Automation runtime parameters are always LISTS of strings, even for a single
# scalar value — that is the StartAutomationExecution contract, not a typo.
print(json.dumps([{
    'Id': 'parkfinder-rollout',
    'Arn': doc_arn,
    'RoleArn': role_arn,
    'Input': json.dumps({
        'AutomationAssumeRole': [automation_role_arn],
        'InstanceIds': ids,
        'TargetGroupArn': [tg],
        'DrainFromAlb': ['true'],
    }),
}], indent=2))
PYEOF

  aws events put-targets --rule "$RULE_NAME" --region "$REGION" \
    --targets "file://$targets" --query 'FailedEntryCount' --output text
  rm -f "$targets"
  info "target wired to $DOC_ROLLOUT"
  info ""
  info "From now on: edit env-main / firebase-key, then './setup.sh bump' to roll it out."
}

# ── association (drift correction) ───────────────────────────────────────────
cmd_association() {
  need INSTANCE_IDS
  local mode="${1:---check}"
  say "State Manager association (30-minute drift correction), mode=$mode"

  # MaxConcurrency=1 / MaxErrors=0 are NOT optional. An association defaults to
  # running against every target at once; combined with a converge that is not
  # perfectly idempotent that is a scheduled outage generator, twice an hour.
  # The converge script's explicit label short-circuit is what makes this a
  # genuine no-op when nothing has changed.
  #
  # Start with --check (report-only). Watch it for a week, confirm it reports
  # "IN SYNC" every run, and only then re-run this with '' to let it converge.
  # delete-association takes an association ID, not a name — look it up first.
  local existing
  existing="$(aws ssm list-associations --region "$REGION" \
    --association-filter-list "key=AssociationName,value=$ASSOCIATION_NAME" \
    --query 'Associations[0].AssociationId' --output text 2>/dev/null || echo None)"
  if [ -n "$existing" ] && [ "$existing" != "None" ]; then
    aws ssm delete-association --association-id "$existing" --region "$REGION"
    info "removed previous association $existing"
  fi

  # Parameters go via a JSON file: the shorthand form quotes badly once the
  # command string contains a space (which it does whenever $mode is set).
  local params; params="$(mktemp)"
  python3 - "$mode" > "$params" <<'PYEOF'
import json, sys
mode = sys.argv[1].strip()
cmd = "/opt/parkfinder/parkfinder-deploy.sh" + ((" " + mode) if mode else "")
print(json.dumps({"commands": [cmd]}))
PYEOF

  aws ssm create-association \
    --association-name "$ASSOCIATION_NAME" \
    --name AWS-RunShellScript \
    --targets "Key=InstanceIds,Values=$(echo "$INSTANCE_IDS" | tr -d ' ')" \
    --parameters "file://$params" \
    --schedule-expression "rate(30 minutes)" \
    --max-concurrency 1 \
    --max-errors 0 \
    --region "$REGION" \
    --query 'AssociationDescription.AssociationId' --output text
  rm -f "$params"
  info "association created in ${mode:-converge} mode"
}

# ── operator commands ────────────────────────────────────────────────────────
cmd_bump() {
  say "Bumping $P_PREFIX/config-version"
  local cur new
  cur="$(aws ssm get-parameter --name "$P_PREFIX/config-version" --region "$REGION" \
         --query Parameter.Value --output text)"
  new=$(( cur + 1 ))
  aws ssm put-parameter --name "$P_PREFIX/config-version" --value "$new" \
    --type String --overwrite --region "$REGION" >/dev/null
  info "config-version $cur -> $new"
  info "EventBridge will start a rolling reload after the debounce (~90s)."
  info "Watch it:  ./setup.sh status"
}

cmd_rollout() {
  need INSTANCE_IDS
  say "Starting rollout by hand"
  local ids_json args="${1:-}"
  ids_json="$(echo "$INSTANCE_IDS" | tr ',' ' ')"
  local params=(
    "AutomationAssumeRole=arn:aws:iam::$ACCOUNT_ID:role/$AUTOMATION_ROLE"
    "InstanceIds=$(echo "$INSTANCE_IDS" | tr -d ' ')"
    "TargetGroupArn=${TARGET_GROUP_ARN:-}"
    "DrainFromAlb=${DRAIN_FROM_ALB:-true}"
    "ConvergeArgs=$args"
  )
  local exec_id
  exec_id="$(aws ssm start-automation-execution --document-name "$DOC_ROLLOUT" \
    --region "$REGION" --parameters "$(IFS=,; echo "${params[*]}")" \
    --query AutomationExecutionId --output text)"
  info "execution $exec_id"
  while :; do
    local st
    st="$(aws ssm get-automation-execution --automation-execution-id "$exec_id" \
          --region "$REGION" --query 'AutomationExecution.AutomationExecutionStatus' --output text)"
    printf '   status: %s\n' "$st"
    case "$st" in Success|Failed|TimedOut|Cancelled) break ;; esac
    sleep 10
  done
}

cmd_status() {
  say "Desired state (Parameter Store)"
  aws ssm get-parameters --region "$REGION" \
    --names "$P_PREFIX/image-tag" "$P_PREFIX/config-version" \
    --query 'Parameters[].[Name,Value,Version]' --output text | sed 's/^/   /'
  # env-main / firebase-key: VERSIONS only, never values.
  aws ssm describe-parameters --region "$REGION" \
    --parameter-filters "Key=Name,Option=BeginsWith,Values=$P_PREFIX" \
    --query 'Parameters[?Type==`SecureString`].[Name,Version,LastModifiedDate]' --output text \
    | sed 's/^/   /'

  say "Recent rollouts"
  aws ssm describe-automation-executions --region "$REGION" \
    --filters "Key=DocumentNamePrefix,Values=$DOC_ROLLOUT" \
    --query 'AutomationExecutionMetadataList[:5].[AutomationExecutionId,AutomationExecutionStatus,ExecutionStartTime]' \
    --output text | sed 's/^/   /' || true

  if [ -n "${TARGET_GROUP_ARN:-}" ]; then
    say "ALB target health"
    aws elbv2 describe-target-health --target-group-arn "$TARGET_GROUP_ARN" --region "$REGION" \
      --query 'TargetHealthDescriptions[].[Target.Id,TargetHealth.State]' --output text | sed 's/^/   /'
  fi
}

case "${1:-preflight}" in
  preflight)    cmd_preflight ;;
  ecr)          cmd_ecr ;;
  params)       cmd_params ;;
  iam)          cmd_iam ;;
  documents)    cmd_documents ;;
  eventbridge)  cmd_eventbridge ;;
  association)  cmd_association "${2:---check}" ;;
  bump)         cmd_bump ;;
  rollout)      cmd_rollout "${2:-}" ;;
  status)       cmd_status ;;
  all)          cmd_preflight; cmd_ecr; cmd_params; cmd_iam; cmd_documents
                say "Done. Next: ./setup.sh eventbridge, then ./setup.sh association --check" ;;
  *) echo "unknown subcommand: $1" >&2
     sed -n '2,30p' "${BASH_SOURCE[0]}" >&2
     exit 2 ;;
esac
