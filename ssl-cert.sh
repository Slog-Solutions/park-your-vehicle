#!/usr/bin/env bash
# PROD ONLY — issues the Let's Encrypt cert the first time, renews it after.
# One script for both; safe to run any time (renew is a no-op unless the
# cert expires within 30 days). Scheduled via cron every 12h — see
# deploy/nginx/BOOTSTRAP.md.
#
# Usage:
#   LETSENCRYPT_EMAIL=you@example.com bash ./ssl-cert.sh   # first issuance
#   bash ./ssl-cert.sh                                      # renew (cron)
#   bash ./ssl-cert.sh --dry-run                            # test against LE staging, changes nothing
#
# Any extra args are passed straight through to certbot.
#
# Webroot mode: nginx keeps running the whole time and serves
# /.well-known/acme-challenge/ from the shared certbot_webroot volume.
set -euo pipefail
cd "$(dirname "$0")"

DOMAIN="parking.slogsolutions.com"
NGINX="parkfinder_nginx_prod"
DC="bash ./dc-prod.sh"   # via bash: dc-prod.sh is tracked without the exec bit
CERT="/etc/letsencrypt/live/${DOMAIN}/fullchain.pem"

log() { echo "[$(date '+%F %T')] $*"; }

is_dry_run=false
for arg in "$@"; do
  [ "$arg" = "--dry-run" ] && is_dry_run=true
done

# 1. nginx must be up — it serves the challenge files.
if [ "$(docker inspect -f '{{.State.Running}}' "$NGINX" 2>/dev/null || echo false)" != "true" ]; then
  log "❌ $NGINX is not running — run ./deploy-prod.sh first."
  exit 1
fi

# 2. Issue or renew.
if docker exec "$NGINX" test -f "$CERT"; then
  log "🔁 Cert exists — renewing if due..."
  # --webroot here overrides any old `standalone` authenticator saved in
  # /etc/letsencrypt/renewal/${DOMAIN}.conf from the previous setup.
  $DC run --rm -T certbot renew \
    --webroot -w /var/www/certbot \
    --non-interactive "$@"
else
  if [ -z "${LETSENCRYPT_EMAIL:-}" ]; then
    log "❌ No cert yet. Set LETSENCRYPT_EMAIL for first issuance:"
    log "   LETSENCRYPT_EMAIL=you@example.com bash ./ssl-cert.sh"
    exit 1
  fi
  log "🆕 No cert — issuing for ${DOMAIN}..."
  $DC run --rm -T certbot certonly \
    --webroot -w /var/www/certbot \
    -d "$DOMAIN" \
    --email "$LETSENCRYPT_EMAIL" \
    --agree-tos --no-eff-email \
    --non-interactive "$@"
fi

if $is_dry_run; then
  log "✅ Dry run OK — nothing changed, nginx not touched."
  exit 0
fi

# 3. Make nginx use the (new) cert.
if docker exec "$NGINX" grep -q 'listen 443' /etc/nginx/conf.d/app.conf; then
  # Already on https.conf — a reload picks up renewed files, zero downtime.
  docker exec "$NGINX" nginx -t
  docker exec "$NGINX" nginx -s reload
  log "✅ nginx reloaded."
else
  # Still on http-only.conf — restart so entrypoint.sh switches to https.conf.
  log "🔀 Switching nginx from HTTP-only to HTTPS..."
  $DC restart nginx
  log "✅ nginx restarted on https.conf."
fi
