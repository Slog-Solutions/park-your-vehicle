#!/usr/bin/env bash
# Convenience wrapper for ad-hoc docker compose commands against the dev
# stack, so you don't have to remember --env-file every time. deploy-dev.sh
# already does this internally for the actual deploy; use this one for
# manual debugging (logs, ps, restart, exec, ...).
#
# Usage:
#   ./dc-dev.sh logs backend --tail=100
#   ./dc-dev.sh ps
#   ./dc-dev.sh restart backend
#   ./dc-dev.sh exec backend sh
set -euo pipefail
cd "$(dirname "$0")"
exec docker compose --env-file frontend/.env -f docker-compose.dev.yml "$@"
