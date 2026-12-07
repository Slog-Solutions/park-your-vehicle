#!/bin/sh
# Start script for the PROD `nginx` container (docker-compose.prod.yml runs it
# with `sh`, so no exec bit is needed).
#
# Picks the config automatically:
#   cert exists  -> https.conf     (80 redirects to 443, 443 serves the site)
#   no cert yet  -> http-only.conf (80 serves the site + ACME webroot)
# so nginx never crash-loops on a missing certificate. After ./ssl-cert.sh
# issues the first cert it restarts this container, which re-runs this
# script and switches to https.conf.
set -eu

DOMAIN="parking.slogsolutions.com"
CERT="/etc/letsencrypt/live/${DOMAIN}/fullchain.pem"
APP_DIR="/etc/nginx/app"

# The stock image's default server block would otherwise load alongside ours.
rm -f /etc/nginx/conf.d/default.conf

if [ -f "$CERT" ]; then
  cp "${APP_DIR}/https.conf" /etc/nginx/conf.d/app.conf
  echo "[entrypoint] cert found for ${DOMAIN} -> using https.conf"
else
  cp "${APP_DIR}/http-only.conf" /etc/nginx/conf.d/app.conf
  echo "[entrypoint] WARNING: no cert at ${CERT} -> using http-only.conf"
  echo "[entrypoint] issue one with: LETSENCRYPT_EMAIL=<email> bash ./ssl-cert.sh"
fi

exec nginx -g 'daemon off;'
