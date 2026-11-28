// server.js
// ------------------------------
// Main Express + Socket.IO server module (loaded by index.js AFTER OTel bootstrap).
// Node built-ins
import http from 'http';
import path from 'path';
import crypto from 'crypto';

// Third-party packages
import express from 'express';
import { Server } from 'socket.io';
import cors from 'cors';
import dotenv from 'dotenv';
import mongoose from 'mongoose';
import swaggerUi from 'swagger-ui-express';
import helmet from 'helmet';
import { sanitizeRequest, defaultEmptyBody } from './middlewares/expressCompat.js';
import rateLimit from 'express-rate-limit';
import jwt from 'jsonwebtoken';
import multer from 'multer';
import cookieParser from 'cookie-parser';

// Rate limiters (H4)
import {
  globalLimiter,
  authLimiter,
  otpLimiter,
  paymentLimiter,
  bookingLimiter,
  searchLimiter,
  uploadLimiter,
} from './middlewares/rateLimiter.js';

// Config & DB
import connectDB from './config/db.js';
// import { validateEnv } from './config/envValidation.js'; // Removed in merge - dev feature
import { connectRedis } from './config/redis.js';
import { swaggerSpec } from './swagger.js';

// Cron jobs
import { startBookingReminderCron, startBbpsSyncCron, startRechargeSyncCron, startAgreementTerminationCron } from './jobs/index.js';
import { startOrphanPaymentWorker } from './workers/orphanPaymentWorker.js';
import { startAbandonedBookingWorker } from './workers/abandonedBookingWorker.js';

// Middleware
import { protect, superAdminOnly } from './middlewares/auth.js';
import { notFoundHandler, errorHandler } from './middlewares/error.middleware.js';
import { correlationIdMiddleware } from './middlewares/correlationId.middleware.js';
import { httpLogger } from './middlewares/pinoHttp.middleware.js';

// Models used by socket handlers
import ParkfindersecondParkingSpace from './models/ParkingSpace.js';
import Booking from './models/Booking.js';
import ParkFinderSecondUser from './models/User.js';
import { Message } from './models/Message.js';
import KwikBbpsOrder from './models/KwikBbpsOrder.js';
import { Ticket } from './models/Ticket.js';

// Routes
import authRoutes from './routes/auth.routes.js';
import operatorRoutes from './routes/operator.routes.js';
import kycRoutes from './routes/kyc.routes.js';
import parkingRoutes from './routes/parking.routes.js';
import bookingRoutes from './routes/booking.routes.js';
import paymentRoutes from './routes/payment.routes.js';
import adminRoutes from './routes/admin.routes.js';
import userTokensRouter from './routes/userToken.routes.js';
import captainRoutes from './routes/captain.routes.js';
import agreementRoutes from './routes/agreement.routes.js';
import policeRoutes from './routes/police.routes.js';
import ratingRoutes from './routes/ratings.routes.js';
import dashboardRoutes from './routes/dashboard.routes.js';
import sellerToBuyerRatingRoutes from './routes/sellerToBuyerRating.routes.js';
import partnerRoutes from './routes/partner.routes.js';
import payoutRoutes from './routes/payout.routes.js';
import kwikBbpsRoutes from './routes/kwikBbps.routes.js';
import bbpsRoutes from './routes/bbps.routes.js';
import rechargeRoutes from './routes/recharge.routes.js';
import supportRoutes from './routes/support.routes.js';
import couponRoutes from './routes/coupon.routes.js';
import recommendationsRoutes from './routes/recommendations.routes.js';
import hireCaptain from './routes/captain.routes.js';
import statsRoutes from './routes/stats.routes.js';
import bannerRoutes from './routes/banner.routes.js';
import statePricingRoutes from './routes/statePricing.routes.js';
import sellerTerms from './routes/sellerTerm.routes.js';
import userTerms from './routes/userTerm.routes.js';
import partnershipBanner from './routes/partnershipBanner.routes.js';
import termsConditionsRoutes from './routes/termsConditions.routes.js';

// Chat support routes
import ticketRoutes from './routes/ticket.routes.js';
import chatRoutes from './routes/chat.routes.js';
import voiceRoutes from './routes/voice.routes.js';
import aiRoutes from './routes/ai.routes.js';
import exotelWebhook from './controllers/voiceWebhook.controller.js';
import supportContextRoutes from './routes/supportContext.routes.js';
import aiSupportRoutes from './routes/aiSupport.routes.js';
import parkingInsightsRoutes from './routes/parkingInsights.routes.js';
import { registerWebRTCSocketHandlers } from './sockets/webrtcVoice.socket.js';
import { handleIncomingMessage } from './services/chat.service.js';

// Booking chat
import bookingChatRoutes from './routes/bookingChat.routes.js';
import enquiryRoutes from './routes/enquiry.routes.js';
import { logger, formatIstIsoTimestamp } from './utils/logger.js';
import { initSentry, Sentry } from './config/sentry.js';
import { prometheusExporter } from './instrumentation.js';
import {
  buildBookingChatRoom,
  createBookingChatMessage,
  ensureBookingChat,
  markBookingChatRead,
  resolveBookingChatAccess,
} from './services/bookingChat.service.js';

// ------------------------------
// Environment
dotenv.config({ quiet: true });
// validateEnv(); // Removed in merge - dev feature

// Initialise Sentry error monitoring (no-op when SENTRY_DSN is not set)
initSentry();

// Global process safeguards â€” never crash silently
process.on('unhandledRejection', (reason, promise) => {
  logger.error('âš ï¸ Unhandled Promise Rejection at:', promise, 'reason:', reason);
});
process.on('uncaughtException', (err) => {
  logger.error('ðŸ’¥ Uncaught Exception thrown:', err);
});

if (!process.env.MONGODB_URI) {
  logger.error('[Startup] MONGODB_URI is not set.');
}

// ------------------------------
// Database
connectDB().catch((err) => {
  logger.error('[Startup] connectDB error:', err);
});

// Redis â€” optional, won't crash server if unavailable
connectRedis().catch(() => { });

// ------------------------------
// Strict Allowed CORS origins & Regex (H5 & H7)
// Plain HTTP and raw IPs removed. Substring matches replaced by strict regex.
const SLOG_REGEX = /^https:\/\/([a-z0-9-]+\.)*slogsolutions\.com$/i;
const LOCALHOST_REGEX = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;

const AllowedOrigin = [
  process.env.FRONTEND_URL,
  process.env.FRONTEND_DEV_URL,
  process.env.ALB_URL,
  'https://parkyourvehicle.slogsolutions.com',
  'https://apark-phi.vercel.app',
  ...(process.env.NODE_ENV !== 'production' ? ['http://localhost:5174', 'http://localhost:5173', 'http://localhost:3000'] : []),
].filter(Boolean);

export const isAllowedOrigin = (origin) => {
  if (!origin) return true; // Mobile apps, server-to-server, health probes
  if (SLOG_REGEX.test(origin)) return true;
  if (AllowedOrigin.includes(origin)) return true;
  if (process.env.NODE_ENV !== 'production' && LOCALHOST_REGEX.test(origin)) return true;
  return false;
};

// ------------------------------
// App + HTTP server + Socket.IO
const app = express();

// Trust the first proxy hop (ALB / Nginx) so client IPs and rate limiting work correctly
app.set('trust proxy', 1);

// Correlation ID & HTTP request logging (Pino-HTTP)
app.use(correlationIdMiddleware);
app.use(httpLogger);

// HTTPS Redirection in production behind ALB / Nginx reverse proxy (H7)
app.use((req, res, next) => {
  if (process.env.NODE_ENV === 'production') {
    const proto = req.headers['x-forwarded-proto'];
    if (proto && proto !== 'https') {
      return res.redirect(301, `https://${req.headers.host}${req.url}`);
    }
  }
  next();
});

// Security headers with CSP & HSTS (H2 & H7)
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'", "'unsafe-inline'", 'https://checkout.razorpay.com', 'https://cdnjs.cloudflare.com'],
        styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
        fontSrc: ["'self'", 'https://fonts.gstatic.com'],
        imgSrc: ["'self'", 'data:', 'blob:', 'https:'],
        connectSrc: ["'self'", 'https://api.razorpay.com', 'https://*.slogsolutions.com', 'wss:', 'ws:'],
        frameSrc: ["'self'", 'https://api.razorpay.com'],
        objectSrc: ["'none'"],
      },
    },
    hsts: {
      maxAge: 31536000,
      includeSubDomains: true,
      preload: true,
    },
  })
);

const server = http.createServer(app);

const io = new Server(server, {
  cors: {
    origin: (origin, cb) => {
      if (isAllowedOrigin(origin)) {
        return cb(null, true);
      }
      return cb(new Error('Socket CORS not allowed'));
    },
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    credentials: true,
  },
});

app.set('io', io);
global.io = io;

// ------------------------------
// Middleware
app.use(
  cors({
    origin: (origin, cb) => {
      if (isAllowedOrigin(origin)) {
        return cb(null, true);
      }
      return cb(new Error('CORS not allowed'));
    },
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Correlation-Id'],
    exposedHeaders: ['X-Correlation-Id'],
    credentials: true,
  })
);

// Raw body for webhook signature verification (must be before json parser)
app.use('/api/payment/webhook', express.raw({ type: 'application/json' }));
// Cashfree signs the exact raw bytes; without this, req.body is a parsed object and every signature check fails.
app.use('/api/payment/cashfree-webhook', express.raw({ type: '*/*', limit: '1mb' }));
app.use('/api/kwik-bbps/webhook', express.raw({ type: 'application/json' }));
app.use('/api/bbps/webhook', express.raw({ type: 'application/json' }));

// Body parsers & cookie parser (H1)
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));
app.use(cookieParser());
app.use(defaultEmptyBody);

// Sanitize request payloads against NoSQL/operator injection (after body parsing)
app.use(sanitizeRequest());

// ------------------------------
// Rate Limiters (H4)
// Global API rate limiter (120 req/min/IP)
app.use('/api', globalLimiter);

// Auth rate limiters
app.use('/api/auth/login', authLimiter);
app.use('/api/auth/operator/login', authLimiter);
app.use('/api/auth/register', authLimiter);
app.use('/api/auth/forgot-password', authLimiter);
app.use('/api/auth/reset-password', authLimiter);
app.use('/api/auth/refresh-token', authLimiter);
app.use('/api/auth/phone/send-otp', otpLimiter);
app.use('/api/auth/send-otp-login', otpLimiter);
app.use('/api/auth/send-phone-otp-login', otpLimiter);
app.use('/api/auth/verify-phone-otp-login', otpLimiter);
app.use('/api/auth/verify-otp-login', otpLimiter);

// OTP rate limiters
app.use('/api/booking/:id/generate-otp', otpLimiter);
app.use('/api/booking/:id/verify-otp', otpLimiter);
app.use('/api/booking/:id/verify-second-otp', otpLimiter);
app.use('/api/booking/seller/:id/checkin-otp', otpLimiter);
app.use('/api/booking/seller/:id/checkout-otp', otpLimiter);
app.use('/api/partner/v1/bookings/:bookingId/checkin/otp', otpLimiter);
app.use('/api/partner/v1/bookings/:bookingId/checkout/otp', otpLimiter);

// Payment rate limiters
app.use('/api/payment/create-order', paymentLimiter);
app.use('/api/payment/create-qr', paymentLimiter);
app.use('/api/payment/initiate-payment', paymentLimiter);
app.use('/api/payment/verify-payment', paymentLimiter);
app.use('/api/payment/create-buyer-qr', paymentLimiter);
app.use('/api/payment/cash-payment', paymentLimiter);
app.use('/api/partner/v1/payments', paymentLimiter);

// Booking creation rate limiters
app.post('/api/booking', bookingLimiter);
app.post('/api/bookings', bookingLimiter);
app.post('/api/partner/v1/bookings', bookingLimiter);

// Search & nearby rate limiters
app.use('/api/parking/near-spaces', searchLimiter);
app.use('/api/parking/spaces/nearby', searchLimiter);
app.get('/api/parking', searchLimiter);

// Uploads rate limiter
app.use('/uploads', uploadLimiter);

// Protect sensitive customer invoice downloads (Issue 5)
// Unauthenticated and unauthorized public visitors cannot download invoices
const uploadsPath = path.join(process.cwd(), 'uploads');
app.use('/uploads/invoices', protect, async (req, res, next) => {
  try {
    const filename = path.basename(req.path);
    const match = filename.match(/^invoice-([0-9a-fA-F]{24})\.pdf$/i);
    if (match) {
      const bookingId = match[1];
      const booking = await Booking.findById(bookingId).select('user').lean();
      if (booking && booking.user?.toString() !== req.user._id.toString() && !req.user.isAdmin && !req.user.isSuperAdmin) {
        return res.status(403).json({ success: false, message: 'Unauthorized invoice access' });
      }
    } else if (!req.user.isAdmin && !req.user.isSuperAdmin) {
      return res.status(403).json({ success: false, message: 'Unauthorized invoice access' });
    }
    next();
  } catch {
    return res.status(500).json({ success: false, message: 'Failed to authorize invoice access' });
  }
});

// Static uploads (excluding unauthorized invoices)
app.use('/uploads', express.static(uploadsPath));

// ------------------------------
// Swagger / API Documentation (Issue 7)
// Protected in production from public unauthorized access unless explicitly enabled
if (process.env.NODE_ENV === 'production' && process.env.ENABLE_SWAGGER_PROD !== 'true') {
  app.use('/api-docs', protect, superAdminOnly, swaggerUi.serve, swaggerUi.setup(swaggerSpec, { explorer: true }));
} else {
  app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec, { explorer: true }));
}

// ------------------------------
// Health check
const healthCheckHandler = (req, res) => {
  res.status(200).json({
    ok: true,
    env: process.env.NODE_ENV || 'development',
    mongoConnected: mongoose.connection.readyState === 1,
    time: formatIstIsoTimestamp(),
  });
};

app.get('/health', healthCheckHandler);
app.get('/api/health', healthCheckHandler);

// Deep readiness probe â€” this one is allowed to FAIL.
//
// /health above always returns 200, which makes it useless as a deploy gate: a
// container booted with a wrong MONGODB_URI, an empty env file, or bad
// credentials still answers 200 and rolls happily onto the second instance.
// The rolling deploy (SSM Automation) and the container HEALTHCHECK gate on
// THIS endpoint instead, so a bad config fails the rollout on instance 1 and
// leaves instance 2 serving the previous config.
//
// Keep /health shallow â€” the ALB uses it for liveness, and a strict dependency
// check there would turn a transient Mongo blip into a full outage.
const readinessHandler = (req, res) => {
  const mongoConnected = mongoose.connection.readyState === 1;
  const ready = mongoConnected;

  res.status(ready ? 200 : 503).json({
    ready,
    mongoConnected,
    env: process.env.NODE_ENV || 'development',
    time: formatIstIsoTimestamp(),
  });
};

app.get('/health/ready', readinessHandler);
app.get('/api/health/ready', readinessHandler);

// Protected OpenTelemetry Prometheus metrics endpoint (superAdmin or bearer scrape token)
if (prometheusExporter) {
  const metricsAuth = (req, res, next) => {
    const scrapeToken = process.env.METRICS_SCRAPE_TOKEN;
    if (scrapeToken && req.headers.authorization === `Bearer ${scrapeToken}`) {
      return next();
    }
    return protect(req, res, () => superAdminOnly(req, res, next));
  };
  app.get('/metrics', metricsAuth, (req, res) => {
    prometheusExporter.getMetricsRequestHandler(req, res);
  });
}

// ------------------------------
// Routes
app.use('/api/users', userTokensRouter);
app.use('/api/auth', authRoutes);
// Seller-managed operators (set OPERATORS_ENABLED=false to switch off)
if (process.env.OPERATORS_ENABLED !== 'false') app.use('/api/operators', operatorRoutes);
app.use('/api/kyc', kycRoutes);
app.use('/api/parking', parkingRoutes);

// Booking routes (keep both singular/plural for older clients)
app.use('/api/booking', bookingRoutes);
app.use('/api/bookings', bookingRoutes);
app.use('/api/recommendations', recommendationsRoutes);

app.use('/api/payment', paymentRoutes);
app.use('/api/kwik-bbps', kwikBbpsRoutes);
app.use('/api/bbps', bbpsRoutes);
app.use('/api/recharge', rechargeRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/captain', captainRoutes);
app.use('/api/agreements', agreementRoutes);
app.use('/api/police', policeRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/payouts', payoutRoutes);

app.use('/api/ratings', ratingRoutes);
app.use('/api/seller-rating', sellerToBuyerRatingRoutes);
app.use('/api/support', supportRoutes);
app.use('/api/partner/v1', partnerRoutes);

// Support chat
app.use('/api/tickets', protect, ticketRoutes);
app.use('/api/chat', protect, chatRoutes);
app.use('/api/booking-chat', protect, bookingChatRoutes);
app.use('/api/voice', protect, voiceRoutes);
app.use('/api/ai', protect, aiRoutes);
app.use('/api/parking-insights', protect, parkingInsightsRoutes);
app.use('/webhooks/exotel', exotelWebhook);
app.use('/api/support/context', supportContextRoutes);
app.use('/api/ai-support', aiSupportRoutes);
app.use('/api/enquiries', enquiryRoutes);

// Captain hire
app.use('/api', hireCaptain);

// Other routes
app.use('/api/coupon', couponRoutes);
app.use('/api/stats', statsRoutes);
app.use('/api/banner', bannerRoutes);
app.use('/api/partnership-banner', partnershipBanner);
app.use('/api/statepricing', statePricingRoutes);
app.use('/api/user-term', userTerms);
app.use('/api/seller-term', sellerTerms);
app.use('/api/terms-conditions', termsConditionsRoutes);

// ------------------------------
// Multer (initialize ONLY if/when needed for multipart endpoints)
const upload = multer();

// ------------------------------
// Simple test + helper
app.get('/test', (req, res) => {
  res.send({ test: 'done' });
});

app.get('/proxy/new-reference', (req, res) => {
  res.json({ reference_id: crypto.randomUUID() });
});

// ------------------------------
// Socket.IO — JWT authentication middleware
// Every connection must supply a valid Bearer token in handshake.auth.token.
// Derived user ID and role are stored on socket.data and NEVER accepted from
// the client again — all room-join guards below use socket.data exclusively.
io.use(async (socket, next) => {
  try {
    let token = socket.handshake.auth?.token || socket.handshake.headers?.authorization || socket.handshake.query?.token;
    if (typeof token === 'string' && token.startsWith('Bearer ')) {
      token = token.slice(7).trim();
    }
    if (!token) return next(new Error('Socket auth: no token'));
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const user = await ParkFinderSecondUser.findById(decoded.id)
      .select('_id name role isAdmin isCaptain isCaptainHired isPolice isSuperAdmin tokenVersion')
      .lean();
    if (!user) return next(new Error('Socket auth: user not found'));
    // Enforce tokenVersion revocation on WebSockets (H1)
    if (typeof decoded.tv === 'number' && typeof user.tokenVersion === 'number' && decoded.tv !== user.tokenVersion) {
      return next(new Error('Socket auth: token revoked'));
    }
    // Store verified identity on socket — never trust client-supplied userId/role
    socket.data.userId = String(user._id);
    socket.data.name = user.name || 'User';
    socket.data.role = user.role || 'buyer';
    socket.data.isAdmin = !!user.isAdmin;
    socket.data.isCaptain = !!user.isCaptain;
    socket.data.isCaptainHired = !!user.isCaptainHired;
    socket.data.isSuperAdmin = !!user.isSuperAdmin;
    return next();
  } catch (err) {
    return next(new Error('Socket auth: invalid token'));
  }
});

// Socket.IO logic
const connectedProviders = {};

io.on('connection', (socket) => {
  // All identity comes from socket.data (verified JWT) — never from event payloads
  const socketUserId = socket.data.userId;
  const socketUserRole = socket.data.role;
  const socketUserName = 'User'; // display name not stored in JWT; use 'User' as default

  socket.on('join-provider-bookings', (providerId) => {
    // A provider may only join their own booking-provider room
    if (!providerId || providerId !== socketUserId) return;
    socket.join(`provider-${socketUserId}`);
  });

  socket.on('register-provider', async (_data) => {
    try {
      // Identity comes from verified socket.data — ignore any client-supplied userId
      const provider = await ParkFinderSecondUser.findById(socketUserId);
      if (!provider) return;
      connectedProviders[socketUserId] = socket.id;
    } catch (error) {
      logger.error('[Socket] register-provider error:', error.message);
    }
  });

  socket.on('notify-nearby-providers', async (data) => {
    try {
      const { userLat, userLng } = data || {};
      if (typeof userLat !== 'number' || typeof userLng !== 'number') return;

      const nearbySpaces = await ParkfindersecondParkingSpace.aggregate([
        {
          $geoNear: {
            near: { type: 'Point', coordinates: [userLng, userLat] },
            distanceField: 'distance',
            maxDistance: 200000, // 200 km
            spherical: true,
          },
        },
        { $project: { owner: 1, distance: 1, _id: 1 } },
      ]);

      if (!nearbySpaces || nearbySpaces.length === 0) return;

      const providerIds = [...new Set(nearbySpaces.map((space) => String(space.owner)))];

      providerIds.forEach((providerId) => {
        const providerSocketId = connectedProviders[providerId];
        if (providerSocketId) {
          const nearestParkingSpace = nearbySpaces.find((space) => String(space.owner) === providerId);
          io.to(providerSocketId).emit('new-parking-request', {
            id: socketUserId, // verified ID from JWT — not from event payload
            location: { latitude: userLat, longitude: userLng },
            parkingSpaceId: nearestParkingSpace?._id,
            distance: nearestParkingSpace?.distance,
          });
        }
      });
    } catch (error) {
      logger.error('[Socket] notify-nearby-providers error:', error.message);
    }
  });

  socket.on('accept-parking-request', (requestData) => {
    try {
      if (!requestData?.providerId) return;
      io.to(`user-${requestData.providerId}`).emit('provider-accepted', {
        providerId: requestData.providerId,
        name: requestData.parkingSpaceId,
        location: requestData.providerLocation,
      });
    } catch (e) {
      logger.error('[Socket] accept-parking-request error:', e.message);
    }
  });

  socket.on('join-user', (userId) => {
    // A user may only join their own notification room
    if (!userId || userId !== socketUserId) return;
    socket.join(`user-${socketUserId}`);
  });

  socket.on('join-seller', (sellerId) => {
    // A seller may only join their own room and must have the seller/operator role
    if (!sellerId || sellerId !== socketUserId) return;
    if (socketUserRole !== 'seller' && socketUserRole !== 'operator') return;
    socket.join(`seller-${socketUserId}`);
  });

  socket.on('join-captain', (captainUserId) => {
    // A captain may only join their own room and must have isCaptain set
    if (!captainUserId || captainUserId !== socketUserId) return;
    if (!socket.data.isCaptain) return;
    socket.join(`captain-${socketUserId}`);
  });

  socket.on('join-support-admin', () => {
    // Only verified admins or superadmins may join the support-admin room
    if (!socket.data.isAdmin && !socket.data.isSuperAdmin) return;
    socket.join('support-admin');
  });

  socket.on('join-kwik-bbps-order', async (orderId) => {
    if (!orderId) return;
    try {
      // Authorization check: Admins or the customer associated with the order only
      if (socket.data.isAdmin || socket.data.isSuperAdmin) {
        return socket.join(`kwik-bbps-order:${orderId}`);
      }
      const order = await KwikBbpsOrder.findOne({ orderId: String(orderId).trim() }).lean();
      if (!order) return;
      const orderUserId = order.notes?.userId || order.notes?.user || order.userId;
      if (orderUserId && String(orderUserId) !== socketUserId) {
        return socket.emit('error', { message: 'Unauthorized to join order room' });
      }
      socket.join(`kwik-bbps-order:${orderId}`);
    } catch (e) {
      logger.error('[Socket] join-kwik-bbps-order error:', e.message);
    }
  });

  socket.on('leave-kwik-bbps-order', (orderId) => {
    if (!orderId) return;
    socket.leave(`kwik-bbps-order:${orderId}`);
  });

  // ── Support Chat Socket Handlers ────────────────────────────────────────────
  // socketUserId / socketUserRole already bound above from socket.data (JWT-verified)

  socket.on('join_ticket', async ({ ticketId }) => {
    if (!ticketId) return;
    try {
      // Authorization check: only ticket creator, assigned agent, or admin can join
      if (!socket.data.isAdmin && !socket.data.isSuperAdmin) {
        const ticket = await Ticket.findById(ticketId).select('userId assignedAgent').lean();
        if (ticket) {
          const ownerId = ticket.userId?.toString();
          const agentId = ticket.assignedAgent?.agentId?.toString();
          if (ownerId !== socketUserId && agentId !== socketUserId) {
            return socket.emit('error', { message: 'Unauthorized to join ticket room' });
          }
        }
      }
      socket.join(`ticket_${ticketId}`);
      const messages = await Message.find({ ticketId })
        .sort({ createdAt: 1 }).limit(50).lean();
      socket.emit('joined', { messages });
    } catch (e) {
      socket.emit('joined', { messages: [] });
    }
  });

  socket.on('send_message', async ({ ticketId, message }) => {
    if (!ticketId || !message?.trim()) return;
    try {
      const { userMsg, aiMsg } = await handleIncomingMessage({
        ticketId,
        senderId: socketUserId,
        senderRole: socketUserRole,
        senderName: socketUserName,
        message,
      });
      io.to(`ticket_${ticketId}`).emit('new_message', { message: userMsg });
      if (aiMsg) {
        setTimeout(() => {
          io.to(`ticket_${ticketId}`).emit('new_message', { message: aiMsg });
        }, 800);
      }
    } catch (e) {
      logger.error('[Support Socket] send_message error:', e.message);
    }
  });

  socket.on('leave_ticket', ({ ticketId }) => {
    if (ticketId) socket.leave(`ticket_${ticketId}`);
  });

  socket.on('typing', ({ ticketId, isTyping }) => {
    if (!ticketId) return;
    socket.to(`ticket_${ticketId}`).emit('typing', {
      userId: socketUserId,
      name: socketUserName,
      isTyping,
    });
  });
  // WebRTC Voice Calling Socket Handlers
  registerWebRTCSocketHandlers(io, socket, { socketUserId, socketUserName, socketUserRole });
  // ── End Support Chat ────────────────────────────────────────────────────────

  // Booking chat events for buyer <-> seller conversation after payment.
  socket.on('join_booking_chat', async ({ bookingId }) => {
    if (!bookingId || !socketUserId) return;
    try {
      const access = await resolveBookingChatAccess({ bookingId, userId: socketUserId });
      if (!access.ok) {
        socket.emit('booking_chat_error', { bookingId, message: access.message });
        return;
      }
      const chat = await ensureBookingChat(access);
      socket.join(buildBookingChatRoom(bookingId));
      await markBookingChatRead({ chat, userId: socketUserId, role: access.role, io });
    } catch (error) {
      logger.error('[Booking Chat] join error:', error.message);
    }
  });

  socket.on('leave_booking_chat', ({ bookingId }) => {
    if (!bookingId) return;
    socket.leave(buildBookingChatRoom(bookingId));
  });

  socket.on('mark_booking_chat_read', async ({ bookingId }) => {
    if (!bookingId || !socketUserId) return;
    try {
      const access = await resolveBookingChatAccess({ bookingId, userId: socketUserId });
      if (!access.ok) return;
      const chat = await ensureBookingChat(access);
      await markBookingChatRead({ chat, userId: socketUserId, role: access.role, io });
    } catch (error) {
      logger.error('[Booking Chat] mark read error:', error.message);
    }
  });

  socket.on('send_booking_chat_message', async ({ bookingId, message }) => {
    if (!bookingId || !socketUserId) return;
    try {
      const access = await resolveBookingChatAccess({ bookingId, userId: socketUserId });
      if (!access.ok) {
        socket.emit('booking_chat_error', { bookingId, message: access.message });
        return;
      }
      const chat = await ensureBookingChat(access);
      const result = await createBookingChatMessage({
        bookingId,
        chat,
        senderId: socketUserId,
        senderRole: access.role,
        senderName: socketUserName,
        message,
        io,
      });
      if (!result.ok) {
        socket.emit('booking_chat_error', { bookingId, message: result.message });
      }
    } catch (error) {
      logger.error('[Booking Chat] send error:', error.message);
    }
  });

  socket.on('disconnect', () => {
    try {
      Object.keys(connectedProviders).forEach((providerId) => {
        if (connectedProviders[providerId] === socket.id) {
          delete connectedProviders[providerId];
        }
      });
    } catch (e) {
      logger.error('[Socket] disconnect cleanup error:', e.message);
    }
  });
})
// ------------------------------
// 404 handler
app.use(notFoundHandler);

// Sentry error handler — must be BEFORE the custom errorHandler so Sentry can
// capture the original Express errors that have not yet been transformed.
// When SENTRY_DSN is not set, setupExpressErrorHandler is a no-op.
if (process.env.SENTRY_DSN) {
  Sentry.setupExpressErrorHandler(app);
}

// Centralized error handler
app.use(errorHandler);

// ------------------------------
// Server start
const PORT = process.env.PORT || 5000;
server.listen(PORT, () => {
  logger.info(` Server running on port ${PORT}`);
});

// ------------------------------
// Cron job bootstrap
try {
  startBookingReminderCron();
} catch (e) {
  logger.error('[Cron] Failed to start booking reminder cron:', e.message);
}

try {
  startRechargeSyncCron();
} catch (e) {
  logger.error('[Cron] Failed to start recharge sync cron:', e.message);
}

try {
  startBbpsSyncCron();
} catch (e) {
  logger.error('[Cron] Failed to start BBPS sync cron:', e.message);
}

try {
  startAgreementTerminationCron();
} catch (e) {
  logger.error('[Cron] Failed to start agreement termination cron:', e.message);
}

try {
  startOrphanPaymentWorker();
} catch (e) {
  logger.error('[Cron] Failed to start orphan payment worker:', e.message);
}

try {
  startAbandonedBookingWorker();
} catch (e) {
  logger.error('[Cron] Failed to start abandoned booking worker:', e.message);
}

const gracefulShutdown = async (signal) => {
  logger.info({ signal }, `[Server] ${signal} received, flushing telemetry before exit`);
  try {
    if (process.env.SENTRY_DSN && Sentry.isInitialized?.()) {
      await Sentry.flush(2000);
    }
  } catch {
    // Ignore Sentry flush errors on shutdown
  }
  server.close(() => {
    process.exit(0);
  });
  setTimeout(() => process.exit(0), 3000).unref();
};

process.once('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.once('SIGINT', () => gracefulShutdown('SIGINT'));
