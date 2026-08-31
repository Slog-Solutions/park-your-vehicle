#!/usr/bin/env bash
# Convenience wrapper for ad-hoc docker compose commands against the prod
# stack, so you don't have to remember --env-file every time. deploy-prod.sh
# already does this internally for the actual deploy; use this one for
# manual debugging (logs, ps, restart, exec, stop, ...).
#
# Usage:
#   ./dc-prod.sh logs nginx --tail=100
#   ./dc-prod.sh ps
#   ./dc-prod.sh stop nginx
#   ./dc-prod.sh up -d nginx
#   ./dc-prod.sh exec backend sh
set -euo pipefail
cd "$(dirname "$0")"
exec docker compose --env-file deploy/frontend-build.env -f docker-compose.prod.yml "$@"
