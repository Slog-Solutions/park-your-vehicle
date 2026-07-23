# ╔═══════════════════════════════════════════════════════════════╗
# ║  ParkYourVehicle — Backend Dockerfile                        ║
# ║  Multi-stage build: smaller image, production deps only      ║
# ╚═══════════════════════════════════════════════════════════════╝

# ── Stage 1: Install production dependencies ─────────────────────────
FROM node:20-alpine AS deps

WORKDIR /app
COPY package*.json ./
RUN npm ci --production --ignore-scripts

# ── Stage 1b: Install ALL deps (dev + prod) — used for local dev only ─
FROM node:20-alpine AS dev-deps

WORKDIR /app
COPY package*.json ./
RUN npm ci                          # Includes devDependencies (nodemon etc.)

# ── Stage 2: Production runner ────────────────────────────────────────
FROM node:20-alpine AS runner

WORKDIR /app

# wget needed for HEALTHCHECK (alpine has no curl)
RUN apk add --no-cache wget

# Non-root user — security best practice
RUN addgroup -g 1001 -S nodejs \
 && adduser  -S nodeuser -u 1001 -G nodejs

# Copy production node_modules from deps stage
COPY --from=deps /app/node_modules ./node_modules

# Copy application source (files excluded by .dockerignore are NOT copied)
COPY . .

# Create uploads dir — used for temp file processing before Cloudinary upload
RUN mkdir -p uploads \
 && chown -R nodeuser:nodejs /app

USER nodeuser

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

CMD ["node", "index.js"]
