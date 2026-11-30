# HTTPS for parking.slogsolutions.com (prod only)

One approach, end to end: **Let's Encrypt via certbot in webroot mode**.

| Piece | Where |
|---|---|
| Cert files | Host `/etc/letsencrypt` (bind-mounted into `nginx` read-only, into `certbot` read-write). Survives every deploy. |
| nginx config | `deploy/nginx/https.conf` if the cert exists, otherwise `deploy/nginx/http-only.conf`. Chosen automatically at container start by `deploy/nginx/entrypoint.sh`, so nginx never crash-loops on a missing cert. |
| ACME challenge | nginx serves `/.well-known/acme-challenge/` on :80 from the `apps_certbot_webroot` volume, which `certbot` writes to. |
| Issue + renew | `ssl-cert.sh` (repo root). One script: issues if there is no cert, renews otherwise, then reloads nginx (or restarts it once to switch from HTTP-only to HTTPS). No nginx downtime on renewal. |

Dev (`docker-compose.dev.yml`, `deploy-dev.sh`) is not involved.

## Prerequisites

- DNS `parking.slogsolutions.com` → this box's public (Elastic) IP.
- EC2 security group: inbound **80 and 443** from `0.0.0.0/0`.
- `./deploy-prod.sh` has run (the GitHub `prod` deploy does this), so `parkfinder_nginx_prod` is up.

## One-time setup on EC2

```bash
cd ~/apps                                   # the repo checkout (PROD_EC2_DEPLOY_PATH)

# 1. Which config did nginx load?
docker logs parkfinder_nginx_prod 2>&1 | grep entrypoint
#    "cert found ... using https.conf"   or   "no cert ... using http-only.conf"

# 2. Remove the OLD standalone renewal cron, if one was ever installed
#    (it stops nginx to bind :80 — no longer needed or wanted).
crontab -l                                  # delete any renew-cert.sh / --standalone line via: crontab -e

# 3. Prove the webroot challenge works (Let's Encrypt staging, changes nothing)
LETSENCRYPT_EMAIL=you@example.com bash ./ssl-cert.sh --dry-run

# 4. Real run: issues the cert if missing (or no-op renews), then switches/reloads nginx
LETSENCRYPT_EMAIL=you@example.com bash ./ssl-cert.sh

# 5. Automatic renewal — every 12h (no-op unless within 30 days of expiry)
crontab -e
# add (adjust the path if the checkout isn't /home/ubuntu/apps):
0 */12 * * * bash /home/ubuntu/apps/ssl-cert.sh >> /home/ubuntu/ssl-cert.log 2>&1
```

The cron user must be able to run `docker` (in the `docker` group, which the
deploy user already is).

## Verify

```bash
curl -I  http://parking.slogsolutions.com               # 301 -> https
curl -I  https://parking.slogsolutions.com              # 200, valid cert
curl     http://parking.slogsolutions.com/health-nginx  # OK
bash ./dc-prod.sh run --rm certbot certificates             # domain + expiry date
```

## Troubleshooting

- **HTTPS down, HTTP works** → nginx is on `http-only.conf` (no cert). Run step 4.
- **Cert under `live/parking.slogsolutions.com-0001/`** (`sudo ls /etc/letsencrypt/live/`)
  → a duplicate lineage from an earlier issuance; nginx looks at the un-suffixed path.
  Inspect with `bash ./dc-prod.sh run --rm certbot certificates`, delete the wrong one with
  `bash ./dc-prod.sh run --rm certbot delete --cert-name <name>`, then re-run step 4.
- **Challenge fails** → check :80 is reachable from the internet (security group) and DNS
  points here. `docker logs parkfinder_nginx_prod` shows the challenge requests.
- **Rate limits**: Let's Encrypt allows 5 certs per domain per week — always use
  `--dry-run` first when experimenting.
