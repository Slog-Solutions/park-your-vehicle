# ╔═══════════════════════════════════════════════════════════════╗
# ║  ParkYourVehicle — Frontend Dockerfile                       ║
# ║  Stage 1: Build Vite/React app on Node                      ║
# ║  Stage 2: Serve with Nginx (tiny image, ~25MB total)         ║
# ╚═══════════════════════════════════════════════════════════════╝

# ── Stage 1: Build ────────────────────────────────────────────────────
FROM node:20-alpine AS builder

WORKDIR /app

# Install deps first for better layer caching
COPY package*.json ./
RUN npm ci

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

# ── Stage 2: Serve with Nginx ─────────────────────────────────────────
FROM nginx:1.27-alpine AS runner

# Remove default nginx config
RUN rm /etc/nginx/conf.d/default.conf

# Copy our custom nginx config
COPY nginx.conf /etc/nginx/conf.d/app.conf

# Copy built static files from builder stage
COPY --from=builder /app/dist /usr/share/nginx/html

# Nginx runs on 80
EXPOSE 80

# Nginx health check
HEALTHCHECK \
  --interval=30s \
  --timeout=3s   \
  --start-period=5s \
  --retries=3 \
  CMD wget -qO- http://127.0.0.1/health-nginx || exit 1

CMD ["nginx", "-g", "daemon off;"]
