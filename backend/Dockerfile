# ╔═══════════════════════════════════════════════════════════════╗
# ║  ParkYourVehicle — Backend Dockerfile                        ║
# ║  Multi-stage build: smaller image, production deps only      ║
# ╚═══════════════════════════════════════════════════════════════╝

# ── Stage 1: Install production dependencies ─────────────────────────
# INSTALL_MODE=ci (default, used by prod): npm ci — fails the build if
# package-lock.json isn't perfectly in sync with package.json. That's the
# right call for prod: reproducible, deterministic, catches drift.
# INSTALL_MODE=install (set by docker-compose.dev.yml): npm install —
# reconciles a newly added/changed dependency even if the lock file is a
# little behind (a fresh feature branch, a merge that touched package.json),
# so a developer's new dependency doesn't hard-fail the dev deploy. The
# tradeoff: dev's installed tree can drift slightly from the committed lock
# file over time — acceptable for dev, not for prod.
FROM node:20-alpine AS deps

WORKDIR /app
COPY package*.json ./
ARG INSTALL_MODE=ci
RUN if [ "$INSTALL_MODE" = "ci" ]; then \
      npm ci --production --ignore-scripts; \
    else \
      npm install --omit=dev --ignore-scripts; \
    fi

# ── Stage 1b: Install ALL deps (dev + prod) — used for local dev only ─
FROM node:20-alpine AS dev-deps

WORKDIR /app
COPY package*.json ./
ARG INSTALL_MODE=ci
RUN if [ "$INSTALL_MODE" = "ci" ]; then npm ci; else npm install; fi  # Includes devDependencies (nodemon etc.)

# ── Stage 2: Production runner ────────────────────────────────────────
FROM node:20-alpine AS runner

WORKDIR /app

# wget needed for HEALTHCHECK (alpine has no curl); tzdata sets container TZ=Asia/Kolkata
RUN apk add --no-cache wget tzdata
ENV TZ=Asia/Kolkata

# Non-root user — security best practice
RUN addgroup -g 1001 -S nodejs \
 && adduser  -S nodeuser -u 1001 -G nodejs

# Copy production node_modules from deps stage
COPY --from=deps --chown=nodeuser:nodejs /app/node_modules ./node_modules

COPY --chown=nodeuser:nodejs . .

RUN mkdir -p uploads \
 && chown nodeuser:nodejs uploads

USER nodeuser

# Optional Sentry release identifier injected at image build time (or overridden via backend/.env)
ARG SENTRY_RELEASE=
ENV SENTRY_RELEASE=${SENTRY_RELEASE}

# Port the app listens on (matches PORT env var, defaults to 5000)
EXPOSE 5000

# ── Health Check ──────────────────────────────────────────────────────
# ALB Target Group + Docker will use this to decide if container is alive.
# start-period=15s: give the app time to connect to MongoDB before checking.
HEALTHCHECK \
  --interval=30s \
  --timeout=5s   \
  --start-period=15s \
  --retries=3 \
  CMD wget -qO- http://localhost:5000/health || exit 1

CMD ["node", "--import", "./instrumentation.js", "index.js"]
