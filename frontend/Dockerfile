# ╔═══════════════════════════════════════════════════════════════╗
# ║  ParkYourVehicle — Frontend Dockerfile                       ║
# ║  Stage 1: Build Vite/React app on Node                      ║
# ║  Stage 2: Hold the built files for the standalone nginx      ║
# ║           container to serve — this image does NOT run       ║
# ║           nginx itself anymore. See deploy/nginx/ and         ║
# ║           docker-compose.prod.yml's `nginx` service: a single ║
# ║           box has no ALB to terminate TLS anymore, so nginx   ║
# ║           needs to be a long-lived container (holding certs)  ║
# ║           independent of every frontend redeploy, not rebuilt ║
# ║           and recreated alongside the SPA bundle each time.   ║
# ╚═══════════════════════════════════════════════════════════════╝

# ── Stage 1: Build ────────────────────────────────────────────────────
FROM node:20-alpine AS builder

WORKDIR /app

# Install deps first for better layer caching
COPY package*.json ./
# INSTALL_MODE=ci (default, used by prod): npm ci — strict, fails if the
# lock file isn't perfectly in sync with package.json.
# INSTALL_MODE=install (set by docker-compose.dev.yml): npm install —
# reconciles a newly added/changed dependency automatically instead of
# hard-failing the dev build. See backend/Dockerfile for the full rationale.
ARG INSTALL_MODE=ci
RUN if [ "$INSTALL_MODE" = "ci" ]; then npm ci; else npm install; fi

# Declare build-time env vars — Vite inlines these into the JS bundle.
# Pass them with: docker build --build-arg VITE_API_URL=https://yourdomain.com/api
# Or via docker-compose build.args
ARG VITE_RAZORPAY_KEY
ARG VITE_API_BASE
ARG VITE_API_URL
ARG VITE_MAPBOX_TOKEN
ARG VITE_BASE_URL
ARG VITE_SOCKET_URL
ARG VITE_GOOGLE_CLIENT_ID

# Make ARGs available as ENV so Vite can read them
ENV VITE_RAZORPAY_KEY=$VITE_RAZORPAY_KEY \
    VITE_API_BASE=$VITE_API_BASE \
    VITE_API_URL=$VITE_API_URL \
    VITE_MAPBOX_TOKEN=$VITE_MAPBOX_TOKEN \
    VITE_BASE_URL=$VITE_BASE_URL \
    VITE_SOCKET_URL=$VITE_SOCKET_URL \
    VITE_GOOGLE_CLIENT_ID=$VITE_GOOGLE_CLIENT_ID

COPY . .
RUN npm run build

# ── Stage 2: Hold the build output ────────────────────────────────────
# Deliberately NOT nginx — this container's only job is to exist as a
# vessel for `docker cp`-equivalent volume population. On `docker compose
# up`, its entrypoint copies /dist into the shared frontend_dist volume
# and exits 0; the nginx container's `depends_on: condition:
# service_completed_successfully` waits for exactly that exit before it
# starts (or, on a redeploy, before nginx is considered converged — nginx
# itself isn't recreated just because this ran again, since plain nginx
# static serving reads files fresh off disk on every request rather than
# holding cached handles, so the new files are visible immediately with
# no reload needed).
FROM alpine:3.20 AS runner
COPY --from=builder /app/dist /dist
CMD ["sh", "-c", "cp -a /dist/. /output/ && echo 'frontend: build output synced to /output'"]
