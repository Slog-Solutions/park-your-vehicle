# Adding TLS/HTTPS

`nginx` terminates TLS itself (see `deploy/nginx/nginx.conf`'s `:443` block)
using a cert issued by certbot in **standalone mode**, run ad-hoc — there's
no persistent `certbot` container. The cert lives at `/etc/letsencrypt` on
the **host**, bind-mounted read-only into the `nginx` container.

## Prerequisites

- DNS for `parking.slogsolutions.com` already points at this box's public IP.
- Security group allows inbound 80 **and** 443 from the internet.
- `./deploy-prod.sh` has already been run at least once.

## First-time cert issuance

**Order matters**: the cert must exist on the host *before* `nginx` starts
with the current config — `ssl_certificate` pointing at a missing file is
fatal, nginx won't even start. If `nginx` is currently running an *older*
HTTP-only config (no `:443` block), get the cert first, then deploy the new
config; if it's already running the current config and crash-looping because
the cert doesn't exist yet, stop it first so certbot can bind :80.

```bash
cd ~/apps

# Make sure nothing else is holding port 80 (stop nginx if it's up)
# Use ./dc-prod.sh, not raw `docker compose` — the compose file requires
# VITE_* build args to interpolate even for a plain `stop`, and dc-prod.sh
# is what supplies --env-file deploy/frontend-build.env for you.
./dc-prod.sh stop nginx 2>/dev/null || true

# Get the real certificate — standalone binds port 80 itself
sudo mkdir -p /etc/letsencrypt /var/lib/letsencrypt
sudo docker run --rm -p 80:80 \
  -v /etc/letsencrypt:/etc/letsencrypt \
  -v /var/lib/letsencrypt:/var/lib/letsencrypt \
  certbot/certbot certonly --standalone \
  -d parking.slogsolutions.com \
  --email <your-admin-email> --agree-tos --no-eff-email
#   Add --staging first for a rate-limit-safe dry run (5 real certs/domain/week).

# Bring nginx up with the current config — it can find the cert now
git pull origin prod   # if you haven't already, to get the :443 block
./deploy-prod.sh

# Verify
curl -I http://parking.slogsolutions.com    # expect: 301 -> https
curl -I https://parking.slogsolutions.com   # expect: 200, valid cert
```

## Renewal

Let's Encrypt certs expire every 90 days. `renew-cert.sh` (below) stops
`nginx` briefly (a few seconds), renews, restarts it — schedule it weekly;
`certbot renew` no-ops unless the cert is within 30 days of expiry, so a
weekly cadence is fine.

**`~/apps/renew-cert.sh`:**
```bash
#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
./dc-prod.sh stop nginx
docker run --rm -p 80:80 \
  -v /etc/letsencrypt:/etc/letsencrypt \
  -v /var/lib/letsencrypt:/var/lib/letsencrypt \
  certbot/certbot renew --standalone --quiet
./dc-prod.sh up -d nginx
```

```bash
chmod +x ~/apps/renew-cert.sh
crontab -e
# add:
0 3 * * 1 /home/ubuntu/apps/renew-cert.sh >> /home/ubuntu/renew-cert.log 2>&1
```

Test it works without waiting for the real schedule:
```bash
~/apps/renew-cert.sh
curl -I https://parking.slogsolutions.com
```
