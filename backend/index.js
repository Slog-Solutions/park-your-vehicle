// index.js
// ------------------------------
// Core imports
import express from 'express';
import http from 'http';
import { Server } from 'socket.io';
import cors from 'cors';
import dotenv from 'dotenv';
import path from 'path';
import mongoose from 'mongoose';
import multer from 'multer';
import axios from 'axios';
import { v4 as uuidv4 } from 'uuid';
import helmet from 'helmet';
import mongoSanitize from 'express-mongo-sanitize';
import rateLimit from 'express-rate-limit';

// App internals
import connectDB from './config/db.js';
import { validateEnv } from './config/envValidation.js';
import { connectRedis } from './config/redis.js';
import { startBookingReminderCron, startBbpsSyncCron, startRechargeSyncCron } from './cronjob.js';
import { protect } from './middleware/auth.js';

// Global Process Safeguards
process.on('unhandledRejection', (reason, promise) => {
  console.error('⚠️ Unhandled Promise Rejection at:', promise, 'reason:', reason);
});

process.on('uncaughtException', (err) => {
  console.error('💥 Uncaught Exception thrown:', err);
});


// Route modules
import authRoutes from './routes/auth.js';
import kycRoutes from './routes/kyc.js';
import parkingRoutes from './routes/parking.js';
import bookingRoutes from './routes/booking.js';
import paymentRoutes from './routes/payment.js';
import adminRoutes from './routes/admin.js';
import userTokensRouter from './routes/userTokenRoutes.js';
import captainRoutes from './routes/captain.js';
import ratingRoutes from './routes/ratings.js';
import dashboardRoutes from './routes/dashboard.js';
import sellerToBuyerRatingRoutes from './routes/sellerToBuyerRatingRoutes.js';
import partnerRoutes from './routes/partner.js';
import payoutRoutes from './routes/payout.routes.js';
// NEW: Separate Kwik BBPS QR routes. Existing payment routes remain unchanged.
import kwikBbpsRoutes from './routes/kwikBbps.js';
// BBPS Bill Payment routes
import bbpsRoutes from './routes/bbps.routes.js';
// import rechargeRoutes from './routes/recharge.routes.js';

// Models used by socket handlers
import ParkfindersecondParkingSpace from './models/ParkingSpace.js';
import ParkFinderSecondUser from './models/User.js';
import supportRoutes from './routes/support.js';

// Swagger
import swaggerUi from 'swagger-ui-express';
import { swaggerSpec } from './swagger.js';

//coupon
import couponRoutes from './routes/coupon.routes.js';
import recommendationsRoutes from './routes/recommendations.js';

// Chat Support
import ticketRoutes from './chatsupport/ticket/ticket.routes.js';
import chatRoutes from './chatsupport/chat/chat.routes.js';
import voiceRoutes from './chatsupport/voice/voice.routes.js';
import aiRoutes from './chatsupport/ai/ai.routes.js';
import exotelWebhook from './chatsupport/voice/voice.webhook.js';
import { handleIncomingMessage } from './chatsupport/chat/chat.service.js';
import { Message } from './models/Message.js';
import { Ticket } from './models/Ticket.js';
import bookingChatRoutes from './bookingchat/bookingChat.routes.js';
import {
  buildBookingChatRoom,
  createBookingChatMessage,
  ensureBookingChat,
  markBookingChatRead,
  resolveBookingChatAccess,
} from './bookingchat/bookingChat.service.js';
import rechargeRoutes from '../backend/routes/recharge.routes.js';

// ------------------------------
// Environment & Boot Checks
dotenv.config();
validateEnv();

// ------------------------------
// Database
try {
  connectDB();
} catch (err) {
  console.error('connectDB() threw an error:', err);
}

// Redis — optional, won't crash server if unavailable
connectRedis().catch(() => {});

// ------------------------------
// Allowed CORS origins (Production Hardened)
const AllowedOrigin = [
  process.env.FRONTEND_URL,
  process.env.FRONTEND_DEV_URL,
  'http://localhost:5174',
  'http://localhost:5173',
  'http://localhost:3000',
  'https://apark-phi.vercel.app',
].filter(Boolean);

// ------------------------------
// App + HTTP server + Socket.IO
const app = express();

// Security Middlewares: Helmet (mongoSanitize is applied after body parsing below,
// since req.body doesn't exist yet at this point in the middleware chain)
app.use(helmet({ contentSecurityPolicy: false }));

// ------------------------------
// Rate Limiters for Security & DoS Protection
// ------------------------------

// 1. Global API Limiter (Protects server from general scraping/DDoS)
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 300, // limit each IP to 300 requests per windowMs
  message: { success: false, message: 'Too many requests from this IP. Please try again later.' },
  standardHeaders: true,
  legacyHeaders: false,
});

// 2. Authentication & Sensitive Auth Limiter (Brute-force protection)
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 15, // limit each IP to 15 auth attempts per 15 mins
  message: { success: false, message: 'Too many authentication attempts from this IP. Please try again in 15 minutes.' },
  standardHeaders: true,
  legacyHeaders: false,
});

// 3. Payment & Financial Transactions Limiter (Prevents transaction spam & gateway API abuse)
const paymentLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 30, // limit each IP to 30 payment operations per 15 mins
  message: { success: false, message: 'Too many payment requests from this IP. Please wait a few minutes before trying again.' },
  standardHeaders: true,
  legacyHeaders: false,
});

// 4. Booking Creation Limiter (Prevents slot hoarding & double-submit spam)
const bookingLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 40,
  message: { success: false, message: 'Too many booking attempts. Please try again in a few minutes.' },
  standardHeaders: true,
  legacyHeaders: false,
});

// 5. Chat & Support Messaging Limiter (Prevents spamming support sockets & endpoints)
const chatLimiter = rateLimit({
  windowMs: 1 * 60 * 1000, // 1 minute
  max: 40,
  message: { success: false, message: 'Message rate limit exceeded. Please slow down.' },
  standardHeaders: true,
  legacyHeaders: false,
});

// Apply rate limiters to sensitive path prefixes
app.use('/api/', apiLimiter);

app.use('/api/auth/login', authLimiter);
app.use('/api/auth/register', authLimiter);
app.use('/api/auth/forgot-password', authLimiter);
app.use('/api/auth/reset-password', authLimiter);
app.use('/api/auth/send-otp', authLimiter);
app.use('/api/auth/verify-otp', authLimiter);
app.use('/api/auth/resend-otp', authLimiter);

app.use('/api/payment', paymentLimiter);
app.use('/api/kwik-bbps', paymentLimiter);
app.use('/api/bbps', paymentLimiter);
app.use('/api/recharge', paymentLimiter);
app.use('/api/payouts', paymentLimiter);

app.use('/api/booking', bookingLimiter);
app.use('/api/bookings', bookingLimiter);

app.use('/api/chat', chatLimiter);
app.use('/api/support', chatLimiter);

app.use(
 "/uploads",
 express.static(path.join("uploads"))
);
const server = http.createServer(app);

const checkCorsOrigin = (origin, cb) => {
  if (!origin || AllowedOrigin.includes(origin) || process.env.NODE_ENV !== 'production') return cb(null, true);
  // Allow local network IP addresses (192.168.x.x, 10.x.x.x, 172.x.x.x) for mobile testing
  if (/^https?:\/\/(localhost|127\.0\.0\.1|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+)(:\d+)?$/.test(origin)) {
    return cb(null, true);
  }
  return cb(new Error('Not allowed by CORS'));
};

const io = new Server(server, {
  cors: {
    origin: checkCorsOrigin,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    credentials: true,
  },
});

app.set('io', io);
global.io = io;

// ------------------------------
// Middleware
// CORS first
app.use(
  cors({
    origin: checkCorsOrigin,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
    credentials: true,
  })
);

app.use("/api/payment/webhook", express.raw({ type: "application/json" }));
// NEW: keep recharge webhook separate, but verify Razorpay signature using raw body.
app.use("/api/kwik-bbps/webhook", express.raw({ type: "application/json" }));
// BBPS bill payment webhook — raw body needed for signature verification
app.use("/api/bbps/webhook", express.raw({ type: "application/json" }));
// Body parsers
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));
// Mongo operator-injection sanitization — must run after body parsing so req.body actually exists
app.use(mongoSanitize());
// Static uploads
const uploadsPath = path.join(process.cwd(), 'uploads');
app.use('/uploads', express.static(uploadsPath));

// ------------------------------
// Swagger (MUST be before route mounts)
app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec, { explorer: true }));
console.log('✅ Swagger UI -> http://localhost:5000/api-docs');

// ------------------------------
// Health check & meta
app.get('/health', (req, res) => {
  res.status(200).json({
    ok: true,
    env: process.env.NODE_ENV || 'development',
    mongoConnected: mongoose.connection.readyState === 1,
    time: new Date().toISOString(),
  });
});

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
// BBPS Bill Payment (categories, billers, fetch-bill, pay, transactions)
app.use('/api/bbps', bbpsRoutes);
app.use('/api/recharge', rechargeRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/captain', captainRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/payouts', payoutRoutes);

// Ratings
app.use('/api/ratings', ratingRoutes);
app.use('/api/seller-rating', sellerToBuyerRatingRoutes);
app.use('/api/support', supportRoutes);
app.use('/api/partner/v1', partnerRoutes);

//support
app.use('/api/tickets', protect, ticketRoutes);
app.use('/api/chat', protect, chatRoutes);
app.use('/api/booking-chat', protect, bookingChatRoutes);
app.use('/api/voice', protect, voiceRoutes);
app.use('/api/ai', aiRoutes);
app.use('/webhooks/exotel', exotelWebhook);
import supportContextRoutes from "./chatsupport/supportContext.routes.js";

app.use("/api/support/context", supportContextRoutes);

//hire captain
import hireCaptain from './routes/captain.routes.js'
app.use('/api',hireCaptain)

//coupon routes

app.use("/api/coupon",couponRoutes)

import stats from './routes/stats.js'
app.use("/api/stats",stats)

import banner from './routes/bannere.route.js'
app.use("/api/banner",banner)

import statePricinng from './routes/statePricing.routes.js'
app.use("/api/statepricing", statePricinng)

import userTerms from './routes/userTerm.js'
app.use("/api/user-term",userTerms)
import sellerTerms from './routes/sellerTerm.js'
app.use("/api/seller-term",sellerTerms)



// ------------------------------
// Multer (initialize ONLY if/when needed for multipart endpoints)
const upload = multer();

// ------------------------------
// Simple test + helper
app.get('/test', (req, res) => {
  res.send({ test: 'done' });
});

app.get('/proxy/new-reference', (req, res) => {
  res.json({ reference_id: uuidv4() });
});

// ------------------------------
// Socket.IO logic
const connectedProviders = {};

io.on('connection', (socket) => {
  console.log('New user connected:', socket.id);

socket.on("join-provider-bookings", (providerId) => {
  if (!providerId) return;

  const room = `provider-${providerId}`;
  socket.join(room);

  console.log(`Provider joined booking room: ${room}`);
});

  socket.on('register-provider', async (data) => {
    try {
      console.log('Registering provider:', data?.userId);
      if (!data?.userId) return;
      const provider = await ParkFinderSecondUser.findById(data.userId);
      if (!provider) {
        console.log('Provider not found:', data.userId);
        return;
      }
      connectedProviders[data.userId] = socket.id;
      console.log('Connected Providers:', connectedProviders);
    } catch (error) {
      console.error('Error registering provider:', error);
    }
  });

  socket.on('notify-nearby-providers', async (data) => {
    try {
      const { userLat, userLng, userId } = data || {};
      if (
        typeof userLat !== 'number' ||
        typeof userLng !== 'number'
      ) {
        console.warn('notify-nearby-providers: invalid coordinates', data);
        return;
      }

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
      console.error('Error notifying nearby providers:', error);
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
      console.error('accept-parking-request error:', e);
    }
  });

  socket.on("join-user", (userId) => {
  if (!userId) return;
  const room = `user-${userId}`;
  socket.join(room);
  console.log(`User joined room: ${room}`);
});

  // Seller joins their own notification room (receives new_buyer_ticket events)
  socket.on("join-seller", (sellerId) => {
    if (!sellerId) return;
    const room = `seller-${sellerId}`;
    socket.join(room);
    console.log(`Seller joined room: ${room}`);
  });

  // Captain joins their own notification room (receives new_user_ticket events)
  socket.on("join-captain", (captainUserId) => {
    if (!captainUserId) return;
    const room = `captain-${captainUserId}`;
    socket.join(room);
    console.log(`Captain joined room: ${room}`);
  });

  // NEW: Dedicated room for Kwik BBPS QR order updates.
  // App can listen for payment completion per orderId without affecting old sockets.
  socket.on('join-kwik-bbps-order', (orderId) => {
    if (!orderId) return;
    const room = `kwik-bbps-order:${orderId}`;
    socket.join(room);
    console.log(`Socket joined Kwik BBPS room: ${room}`);
  });

  socket.on('leave-kwik-bbps-order', (orderId) => {
    if (!orderId) return;
    socket.leave(`kwik-bbps-order:${orderId}`);
  });

  // ── Support Chat Socket Handlers ─────────────────────────────────────────
  const socketUserId = socket.handshake.auth?.userId;
  const socketUserName = socket.handshake.auth?.name || "User";
  const socketUserRole = socket.handshake.auth?.role || "buyer";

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

  // Socket send_message fallback handler — logs and ignores duplicate saves since REST API handles persistence & broadcast
  socket.on('send_message', async ({ ticketId, message }) => {
    if (!ticketId || !message?.trim()) return;
    console.log('[Support Socket] send_message event received via socket (REST is persistence authority)');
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
  // Flutter can use the same names directly:
  // join_booking_chat, leave_booking_chat, send_booking_chat_message,
  // booking_chat_message, booking_chat_unread_count, mark_booking_chat_read
  socket.on('join_booking_chat', async ({ bookingId }) => {
    if (!bookingId || !socketUserId) return;

    try {
      const access = await resolveBookingChatAccess({
        bookingId,
        userId: socketUserId,
      });

      if (!access.ok) {
        socket.emit('booking_chat_error', { bookingId, message: access.message });
        return;
      }

      const chat = await ensureBookingChat(access);
      socket.join(buildBookingChatRoom(bookingId));

      await markBookingChatRead({
        chat,
        userId: socketUserId,
        role: access.role,
        io,
      });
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
      const access = await resolveBookingChatAccess({
        bookingId,
        userId: socketUserId,
      });
      if (!access.ok) return;

      const chat = await ensureBookingChat(access);
      await markBookingChatRead({
        chat,
        userId: socketUserId,
        role: access.role,
        io,
      });
    } catch (error) {
      console.error('[Booking Chat] mark read error:', error.message);
    }
  });

  socket.on('send_booking_chat_message', async ({ bookingId, message }) => {
    if (!bookingId || !socketUserId) return;

    try {
      const access = await resolveBookingChatAccess({
        bookingId,
        userId: socketUserId,
      });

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
          console.log('Provider disconnected:', providerId);
        }
      });
    } catch (e) {
      console.error('disconnect cleanup error:', e);
    }
  });
});

// ------------------------------
// 404 and error handlers (kept minimal & safe)
app.use((req, res, next) => {
  if (req.path === '/' || req.path === '') {
    // Helpful landing
    return res.status(200).send(
      `<div style="font-family: system-ui, Arial; padding: 24px">
        <h2>Carfour backend is running ✅</h2>
        <p>Open <a href="/api-docs">/api-docs</a> for Swagger UI.</p>
      </div>`
    );
  }
  return res.status(404).json({ message: 'Not Found', path: req.path });
});

// Centralized error handler
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  console.error('Unhandled Error:', err);
  const status = err.status || 500;
  res.status(status).json({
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
  console.error('Failed to start cron job:', e);
}

// Recharge weekly sync cron
try {
  startRechargeSyncCron();
} catch (e) {
  console.error('Failed to start Recharge sync cron:', e);
}

// BBPS weekly sync cron
try {
  startBbpsSyncCron();
} catch (e) {
  console.error('Failed to start BBPS sync cron:', e);
}

// ------------------------------
// Graceful Shutdown Handler
const gracefulShutdown = (signal) => {
  console.log(`\n🛑 Received ${signal}. Gracefully closing HTTP server & database connections...`);
  server.close(async () => {
    try {
      await mongoose.connection.close();
      console.log('✅ Mongoose connection closed. Server shut down cleanly.');
      process.exit(0);
    } catch (err) {
      console.error('Error during DB connection closure:', err);
      process.exit(1);
    }
  });

  // Force close after 10s if hanging
  setTimeout(() => {
    console.error('⚠️ Forcing server shutdown after 10s timeout.');
    process.exit(1);
  }, 10000);
};

process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('SIGINT', () => gracefulShutdown('SIGINT'));