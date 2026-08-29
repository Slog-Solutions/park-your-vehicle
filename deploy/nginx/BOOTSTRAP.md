# First-time TLS cert bootstrap

Do this **once**, the first time this architecture goes live on a box with no
existing cert. Every deploy after this is fully automatic (certbot renews in
the background; nginx picks up the renewed cert without a restart, since it
re-reads the cert files on the next TLS handshake).

**Why this can't be automatic:** `nginx.conf`'s port-443 server block points
`ssl_certificate` at `/etc/letsencrypt/live/parking.slogsolutions.com/fullchain.pem`.
On a brand-new box that file doesn't exist yet, and nginx refuses to even
*start* with a `ssl_certificate` directive pointing at a missing file — so
nginx can't come up to serve the ACME HTTP-01 challenge that would let
certbot obtain the very cert nginx needs to start. Break the loop once, by
hand, then it never comes up again (the cert renews long before it expires,
and the container is never recreated with an empty volume).

## Prerequisites

- DNS for `parking.slogsolutions.com` already points at this box's public IP.
- Port 80 is reachable from the internet (security group allows it) — the
  ACME HTTP-01 challenge is over plain HTTP, port 443 isn't needed yet for
  this step.
- `docker-compose.prod.yml` and `nginx.conf` are already on the box at
  `/opt/parkfinder/` (i.e. at least one `parkfinder-deploy.sh` run has
  happened, or you've placed them there manually for this first run).

## Steps

```bash
cd /opt/parkfinder

# 1. Bring up everything EXCEPT nginx first. The backend and the frontend
#    file-copier can start fine without a cert existing.
docker compose up -d backend frontend certbot

# 2. Start nginx with a TEMPORARY self-signed cert, just so it can bind
#    port 443 and successfully start (the location block that serves the
#    ACME challenge only needs port 80 to be listening, which the self-
#    signed cert doesn't block).
mkdir -p /opt/parkfinder/letsencrypt/live/parking.slogsolutions.com
docker run --rm -v parkfinder_letsencrypt:/etc/letsencrypt alpine/openssl \
  req -x509 -nodes -newkey rsa:2048 -days 1 \
  -keyout /etc/letsencrypt/live/parking.slogsolutions.com/privkey.pem \
  -out    /etc/letsencrypt/live/parking.slogsolutions.com/fullchain.pem \
  -subj "/CN=parking.slogsolutions.com"

docker compose up -d nginx

# 3. Confirm port 80 is actually reachable and serving the challenge path
#    through nginx before asking Let's Encrypt to hit it — a DNS or
#    security-group mistake here just wastes a rate-limited attempt below.
curl -I http://parking.slogsolutions.com/health-nginx   # expect: 200

# 4. Ask certbot for the REAL certificate, using the webroot it shares
#    with nginx (see the certbot_webroot volume in docker-compose.prod.yml).
docker compose run --rm certbot certonly \
  --webroot -w /var/www/certbot \
  -d parking.slogsolutions.com \
  --email <ADMIN_EMAIL> --agree-tos --no-eff-email

# 5. Reload nginx so it picks up the real cert (it's already listening on
#    443 with the temporary one — a reload swaps the files in place, no
#    downtime, no port rebind).
docker compose exec nginx nginx -s reload

# 6. Verify.
curl -I https://parking.slogsolutions.com/health-nginx   # expect: 200, valid cert
```

Add `--staging` to the `certbot certonly` command on a **first dry run** if
you want to confirm the whole flow works without spending one of Let's
Encrypt's real-certificate rate-limit attempts (5 duplicate certs per
registered domain per week). Drop `--staging` once you've confirmed it and
run step 4 again for the real cert — a staging cert is signed by a
untrusted-by-browsers test CA and must not be left in place.

## After this

- `certbot` (already running from step 1) renews automatically — its
  entrypoint loop checks every 12h and only actually renews when the cert
  is within 30 days of expiry, which `certbot renew` no-ops otherwise.
- Nothing more to do. `parkfinder-deploy.sh` never touches `/etc/letsencrypt`
  — that volume is untouched by every subsequent app deploy.
