# Adding TLS/HTTPS (do this whenever you're ready — not required to run)

`nginx` currently runs **plain HTTP only** — deliberately, so the stack has
nothing blocking it from coming up clean. There's no `certbot` service in
`docker-compose.prod.yml` right now and no `:443` block in
`deploy/nginx/nginx.conf`. This is the manual procedure for adding HTTPS
when you decide to switch it on.

## Prerequisites

- DNS for `parking.slogsolutions.com` already points at this box's public IP.
- Security group allows inbound 80 **and** 443 from the internet.
- `./deploy-prod.sh` has already been run at least once (backend/frontend/nginx
  are up and healthy over plain HTTP).

## Steps

```bash
cd ~/apps   # or wherever this checkout lives

# 1. Get a certificate. Ad-hoc container, host-mounted directories — no
#    compose service needed for this one-off.
sudo mkdir -p /etc/letsencrypt /var/lib/letsencrypt
docker run --rm \
  -v /etc/letsencrypt:/etc/letsencrypt \
  -v /var/lib/letsencrypt:/var/lib/letsencrypt \
  -p 80:80 \
  certbot/certbot certonly --standalone \
  -d parking.slogsolutions.com \
  --email <your-admin-email> --agree-tos --no-eff-email
#   --standalone binds port 80 itself, so stop nginx first if it's already
#   holding that port: `docker compose -f docker-compose.prod.yml stop nginx`,
#   run the command above, then start nginx again in step 3.
#   Add --staging first if you want a rate-limit-safe dry run.

# 2. Add a :443 server block to deploy/nginx/nginx.conf, e.g.:
#
#   server {
#       listen 443 ssl;
#       listen [::]:443 ssl;
#       http2 on;
#       server_name parking.slogsolutions.com;
#       ssl_certificate     /etc/letsencrypt/live/parking.slogsolutions.com/fullchain.pem;
#       ssl_certificate_key /etc/letsencrypt/live/parking.slogsolutions.com/privkey.pem;
#       ssl_protocols       TLSv1.2 TLSv1.3;
#       # ... same location / block as the existing :80 server ...
#   }
#
#   And mount the real cert into the nginx service in
#   docker-compose.prod.yml (it's currently NOT mounted there at all):
#     volumes:
#       - ./deploy/nginx/nginx.conf:/etc/nginx/conf.d/app.conf:ro
#       - /etc/letsencrypt:/etc/letsencrypt:ro

# 3. Apply it.
docker compose -f docker-compose.prod.yml up -d nginx   # recreates with the new mount
# or, if only nginx.conf changed and the mount was already in place:
docker exec parkfinder_nginx_prod nginx -s reload

# 4. Verify.
curl -I https://parking.slogsolutions.com/health-nginx   # expect: 200, valid cert
```

## Renewal

`certbot renew` needs to run periodically (Let's Encrypt certs expire every
90 days). Simplest for a manual setup: a cron job on the box —

```cron
0 3 * * 1 docker run --rm -v /etc/letsencrypt:/etc/letsencrypt -v /var/lib/letsencrypt:/var/lib/letsencrypt certbot/certbot renew --quiet && docker exec parkfinder_nginx_prod nginx -s reload
```

(weekly is fine — `certbot renew` no-ops unless the cert is within 30 days
of expiry). A persistent `certbot` sidecar container doing this same loop is
the alternative if you'd rather not use cron — ask if you want that added
back into `docker-compose.prod.yml`.
