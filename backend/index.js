// index.js
// ------------------------------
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
import mongoSanitize from 'express-mongo-sanitize';
import rateLimit from 'express-rate-limit';
import multer from 'multer';

// Config & DB
import connectDB from './config/db.js';
import { connectRedis } from './config/redis.js';
import { swaggerSpec } from './swagger.js';

// Cron jobs
import { startBookingReminderCron, startBbpsSyncCron, startRechargeSyncCron } from './cronjob.js';
import { startOrphanPaymentWorker } from './worker/orphanPaymentWorker.js';

// Middleware
import { protect, adminOnly } from './middleware/auth.js';

// Models used by socket handlers
import ParkfindersecondParkingSpace from './models/ParkingSpace.js';
import ParkFinderSecondUser from './models/User.js';
import { Message } from './models/Message.js';

// Routes
import authRoutes from './routes/auth.js';
import kycRoutes from './routes/kyc.js';
import parkingRoutes from './routes/parking.js';
import bookingRoutes from './routes/booking.js';
import paymentRoutes from './routes/payment.js';
import adminRoutes from './routes/admin.js';
import userTokensRouter from './routes/userTokenRoutes.js';
import captainRoutes from './routes/captain.js';
import policeRoutes from './routes/police.js';
import ratingRoutes from './routes/ratings.js';
import dashboardRoutes from './routes/dashboard.js';
import sellerToBuyerRatingRoutes from './routes/sellerToBuyerRatingRoutes.js';
import partnerRoutes from './routes/partner.js';
import payoutRoutes from './routes/payout.routes.js';
import kwikBbpsRoutes from './routes/kwikBbps.js';
import bbpsRoutes from './routes/bbps.routes.js';
import rechargeRoutes from './routes/recharge.routes.js';
import supportRoutes from './routes/support.js';
import couponRoutes from './routes/coupon.routes.js';
import recommendationsRoutes from './routes/recommendations.js';
import hireCaptain from './routes/captain.routes.js';
import statsRoutes from './routes/stats.js';
import bannerRoutes from './routes/bannere.route.js';
import statePricingRoutes from './routes/statePricing.routes.js';
import sellerTerms from './routes/sellerTerm.js';
import userTerms from './routes/userTerm.js';
import partnershipBanner from './routes/partnershipBanner.route.js';
import termsConditionsRoutes from './routes/termsConditions.routes.js';
import posthogRoutes from './services/posthog/posthog.routes.js';
import fastagRoutes from './routes/fastag.js';

// Chat support routes
import ticketRoutes from './modules/chatsupport/ticket/ticket.routes.js';
import chatRoutes from './modules/chatsupport/chat/chat.routes.js';
import voiceRoutes from './modules/chatsupport/voice/voice.routes.js';
import aiRoutes from './modules/chatsupport/ai/ai.routes.js';
import exotelWebhook from './modules/chatsupport/voice/voice.webhook.js';
import supportContextRoutes from './modules/chatsupport/supportContext.routes.js';
import { handleIncomingMessage } from './modules/chatsupport/chat/chat.service.js';

// Booking chat
import bookingChatRoutes from './modules/bookingchat/bookingChat.routes.js';
import {
  buildBookingChatRoom,
  createBookingChatMessage,
  ensureBookingChat,
  markBookingChatRead,
  resolveBookingChatAccess,
} from './modules/bookingchat/bookingChat.service.js';

// ------------------------------
// Environment
dotenv.config();

// Global process safeguards — never crash silently
process.on('unhandledRejection', (reason, promise) => {
  console.error('⚠️ Unhandled Promise Rejection at:', promise, 'reason:', reason);
});
process.on('uncaughtException', (err) => {
  console.error('💥 Uncaught Exception thrown:', err);
});

if (!process.env.MONGODB_URI) {
  console.error('[Startup] MONGODB_URI is not set.');
}

// ------------------------------
// Database
try {
  connectDB();
} catch (err) {
  console.error('[Startup] connectDB error:', err);
}

// Redis — optional, won't crash server if unavailable
connectRedis().catch(() => { });

// ------------------------------
// Allowed CORS origins
const AllowedOrigin = [
  process.env.FRONTEND_URL,
  process.env.FRONTEND_DEV_URL,
  process.env.ALB_URL,
  'http://parkyourvehicle.slogsolutions.com',
  'https://parkyourvehicle.slogsolutions.com',
  'http://localhost:5174',
  'http://localhost:5173',
  'http://localhost:3000',
  'https://apark-phi.vercel.app',
].filter(Boolean);

// ------------------------------
// App + HTTP server + Socket.IO
const app = express();

// Trust the first proxy hop (ALB / Nginx) so client IPs and rate limiting work correctly
app.set('trust proxy', 1);

// Security headers (CSP disabled — API serves cross-origin frontend + Swagger)
app.use(helmet({ contentSecurityPolicy: false }));

const server = http.createServer(app);

const io = new Server(server, {
  cors: {
    origin: (origin, cb) => cb(null, true),  // Allow all origins for WebSocket connections behind Nginx/ALB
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
      // Only true when docker-compose.dev.yml's NODE_ENV: development is set —
      // prod's compose file never sets NODE_ENV, so this is undefined there
      // and this branch never applies to production. Dev VPS IPs/ports change
      // across redeploys/devices; re-editing FRONTEND_URL every time isn't
      // worth it for an environment with no real payment/user data at stake.
      if (process.env.NODE_ENV === 'development') {
        return cb(null, true);
      }
      if (!origin || AllowedOrigin.includes(origin) || origin.includes('slogsolution.com') || origin.includes('elb.amazonaws.com')) {
        return cb(null, true);
      }
      return cb(new Error('CORS not allowed'));
    },
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
    credentials: true,
  })
);

// Raw body for webhook signature verification (must be before json parser)
app.use('/api/payment/webhook', express.raw({ type: 'application/json' }));
app.use('/api/kwik-bbps/webhook', express.raw({ type: 'application/json' }));
app.use('/api/bbps/webhook', express.raw({ type: 'application/json' }));

// Body parsers
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Sanitize request payloads against NoSQL/operator injection (after body parsing)
app.use(mongoSanitize());

// Rate limiter for authentication & sensitive endpoints
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 20, // limit each IP to 20 auth attempts per window
  message: { success: false, message: 'Too many authentication attempts from this IP. Please try again in 15 minutes.' },
  standardHeaders: true,
  legacyHeaders: false,
});
app.use('/api/auth/login', authLimiter);
app.use('/api/auth/register', authLimiter);
app.use('/api/auth/forgot-password', authLimiter);
app.use('/api/auth/reset-password', authLimiter);

// Static uploads
const uploadsPath = path.join(process.cwd(), 'uploads');
app.use('/uploads', express.static(uploadsPath));

// ------------------------------
// Swagger
app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec, { explorer: true }));

// ------------------------------
// Health check
const healthCheckHandler = (req, res) => {
  res.status(200).json({
    ok: true,
    env: process.env.NODE_ENV || 'development',
    mongoConnected: mongoose.connection.readyState === 1,
    time: new Date().toISOString(),
  });
};

app.get('/health', healthCheckHandler);
app.get('/api/health', healthCheckHandler);

// ------------------------------
// Routes
app.use('/api/users', userTokensRouter);
app.use('/api/auth', authRoutes);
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
app.use('/api/ai', aiRoutes);
app.use('/webhooks/exotel', exotelWebhook);
app.use('/api/support/context', supportContextRoutes);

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
app.use('/api/admin/analytics', protect, adminOnly, posthogRoutes);

app.use('/api/fastag', fastagRoutes);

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
// Socket.IO logic
const connectedProviders = {};

io.on('connection', (socket) => {
  socket.on('join-provider-bookings', (providerId) => {
    if (!providerId) return;
    socket.join(`provider-${providerId}`);
  });

  socket.on('register-provider', async (data) => {
    try {
      if (!data?.userId) return;
      const provider = await ParkFinderSecondUser.findById(data.userId);
      if (!provider) return;
      connectedProviders[data.userId] = socket.id;
    } catch (error) {
      console.error('[Socket] register-provider error:', error.message);
    }
  });

  socket.on('notify-nearby-providers', async (data) => {
    try {
      const { userLat, userLng, userId } = data || {};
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
            id: userId,
            location: { latitude: userLat, longitude: userLng },
            parkingSpaceId: nearestParkingSpace?._id,
            distance: nearestParkingSpace?.distance,
          });
        }
      });
    } catch (error) {
      console.error('[Socket] notify-nearby-providers error:', error.message);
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
      console.error('[Socket] accept-parking-request error:', e.message);
    }
  });

  socket.on('join-user', (userId) => {
    if (!userId) return;
    socket.join(`user-${userId}`);
  });

  socket.on('join-seller', (sellerId) => {
    if (!sellerId) return;
    socket.join(`seller-${sellerId}`);
  });

  socket.on('join-captain', (captainUserId) => {
    if (!captainUserId) return;
    socket.join(`captain-${captainUserId}`);
  });

  socket.on('join-kwik-bbps-order', (orderId) => {
    if (!orderId) return;
    socket.join(`kwik-bbps-order:${orderId}`);
  });

  socket.on('leave-kwik-bbps-order', (orderId) => {
    if (!orderId) return;
    socket.leave(`kwik-bbps-order:${orderId}`);
  });

  // ── Support Chat Socket Handlers ─────────────────────────────────────────
  const socketUserId = socket.handshake.auth?.userId;
  const socketUserName = socket.handshake.auth?.name || 'User';
  const socketUserRole = socket.handshake.auth?.role || 'buyer';

  socket.on('join_ticket', async ({ ticketId }) => {
    if (!ticketId) return;
    socket.join(`ticket_${ticketId}`);
    try {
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
      console.error('[Support Socket] send_message error:', e.message);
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
  // ── End Support Chat ──────────────────────────────────────────────────────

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
      console.error('[Booking Chat] join error:', error.message);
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
      console.error('[Booking Chat] mark read error:', error.message);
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
      console.error('[Booking Chat] send error:', error.message);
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
      console.error('[Socket] disconnect cleanup error:', e.message);
    }
  });
});

// ------------------------------
// 404 handler
app.use((req, res, next) => {
  if (req.path === '/' || req.path === '') {
    return res.status(200).send(
      `<div style="font-family: system-ui, Arial; padding: 24px">
        <h2>ParkYourVehicle backend is running ✅</h2>
        <p>Open <a href="/api-docs">/api-docs</a> for Swagger UI.</p>
      </div>`
    );
  }
  return res.status(404).json({ message: 'Not Found', path: req.path });
});

// Centralized error handler
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  console.error('[Error Handler]', err.stack || err.message || err);

  // 1. Zod Validation Errors
  if (err.name === 'ZodError' || err.constructor?.name === 'ZodError') {
    const fields = err.issues?.map(issue => ({
      field: issue.path.join('.'),
      message: issue.message
    })) || [];
    return res.status(400).json({
      success: false,
      message: fields[0]?.message || 'Validation failed',
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Validation failed',
        fields
      }
    });
  }

  // 2. Authentication Errors (e.g. JWT invalid/expired)
  if (err.name === 'UnauthorizedError' || err.name === 'JsonWebTokenError' || err.name === 'TokenExpiredError') {
    return res.status(401).json({
      success: false,
      message: err.message || 'Authentication failed'
    });
  }

  // 3. Authorization / Permission Errors
  if (err.status === 403 || err.message?.toLowerCase().includes('access denied') || err.message?.toLowerCase().includes('forbidden')) {
    return res.status(403).json({
      success: false,
      message: err.message || 'Forbidden'
    });
  }

  // 4. Resource Not Found Errors
  if (err.status === 404 || err.message?.toLowerCase().includes('not found')) {
    return res.status(404).json({
      success: false,
      message: err.message || 'Not Found'
    });
  }

  const status = err.status || 500;
  res.status(status).json({
    success: false,
    message: err.message || 'Server Error',
    status,
  });
});

// ------------------------------
// Server start
const PORT = process.env.PORT || 5000;
server.listen(PORT, () => {
  console.log(`🚀 Server running on port ${PORT}`);
});

// ------------------------------
// Cron job bootstrap
try {
  startBookingReminderCron();
} catch (e) {
  console.error('[Cron] Failed to start booking reminder cron:', e.message);
}

try {
  startRechargeSyncCron();
} catch (e) {
  console.error('[Cron] Failed to start recharge sync cron:', e.message);
}

try {
  startBbpsSyncCron();
} catch (e) {
  console.error('[Cron] Failed to start BBPS sync cron:', e.message);
}

try {
  startOrphanPaymentWorker();
} catch (e) {
  console.error('[Cron] Failed to start orphan payment worker:', e.message);
}