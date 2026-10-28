// index.js
// ------------------------------
import 'dotenv/config';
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
// import { validateEnv } from './config/envValidation.js'; // Removed in merge - dev feature
import { connectRedis } from './config/redis.js';
import { swaggerSpec } from './swagger.js';

// Cron jobs
import { startBookingReminderCron, startBbpsSyncCron, startRechargeSyncCron } from './jobs/index.js';
import { startOrphanPaymentWorker } from './workers/orphanPaymentWorker.js';
import { startAbandonedBookingWorker } from './workers/abandonedBookingWorker.js';

// Middleware
import { protect } from './middlewares/auth.js';
import { notFoundHandler, errorHandler } from './middlewares/error.middleware.js';

// Models used by socket handlers
import ParkfindersecondParkingSpace from './models/ParkingSpace.js';
import ParkFinderSecondUser from './models/User.js';
import { Message } from './models/Message.js';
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
import aiSupportRoutes from './routes/aiSupport.routes.js';
import exotelWebhook from './controllers/voiceWebhook.controller.js';
import supportContextRoutes from './routes/supportContext.routes.js';
import { handleIncomingMessage } from './services/chat.service.js';
import { registerWebRTCSocketHandlers } from './sockets/webrtcVoice.socket.js';

// Booking chat
import bookingChatRoutes from './routes/bookingChat.routes.js';
import {
  buildBookingChatRoom,
  createBookingChatMessage,
  ensureBookingChat,
  markBookingChatRead,
  resolveBookingChatAccess,
} from './services/bookingChat.service.js';

// ------------------------------
// Environment
dotenv.config();
// validateEnv(); // Removed in merge - dev feature

// Global process safeguards â€” never crash silently
process.on('unhandledRejection', (reason, promise) => {
  console.error('âš ï¸ Unhandled Promise Rejection at:', promise, 'reason:', reason);
});
process.on('uncaughtException', (err) => {
  console.error('ðŸ’¥ Uncaught Exception thrown:', err);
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

// Redis â€” optional, won't crash server if unavailable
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
  // A browser's Origin header is always scheme://host — never a bare IP —
  // so this must include http:// to ever match via the exact-match check
  // below. (No https:// entry: nginx doesn't terminate TLS yet, so a
  // browser can never actually send Origin: https://15.252.76.113 today.)
  'http://15.252.76.113',
].filter(Boolean);

// ------------------------------
// App + HTTP server + Socket.IO
const app = express();

// Trust the first proxy hop (ALB / Nginx) so client IPs and rate limiting work correctly
app.set('trust proxy', 1);

// Security headers (CSP disabled â€” API serves cross-origin frontend + Swagger)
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
      // 'slogsolution.com' (missing the trailing 's') never matched the
      // real domain 'slogsolutions.com' as a substring — every character
      // up to '.com' lines up EXCEPT the real domain has an extra 's'
      // right before '.com' that this pattern doesn't account for, so this
      // whole clause was silently dead for the actual company domain.
      if (!origin || AllowedOrigin.includes(origin) || origin.includes('slogsolutions.com') || origin.includes('elb.amazonaws.com')) {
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
app.use('/api/auth/operator/login', authLimiter);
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
    time: new Date().toISOString(),
  });
};

app.get('/health/ready', readinessHandler);
app.get('/api/health/ready', readinessHandler);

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
app.use('/api/ai-support', aiSupportRoutes);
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

  socket.on('join-support-admin', () => {
    socket.join('support-admin');
  });

  socket.on('join_support_admin', () => {
    socket.join('support-admin');
  });

  socket.on('join-kwik-bbps-order', (orderId) => {
    if (!orderId) return;
    socket.join(`kwik-bbps-order:${orderId}`);
  });

  socket.on('leave-kwik-bbps-order', (orderId) => {
    if (!orderId) return;
    socket.leave(`kwik-bbps-order:${orderId}`);
  });

  // ── Support Chat Socket Handlers ──
  let socketUserId = socket.handshake.auth?.userId;
  let socketUserName = socket.handshake.auth?.name || 'User';
  let socketUserRole = socket.handshake.auth?.role;
  let socketIsAdmin = Boolean(socket.handshake.auth?.isAdmin || socket.handshake.auth?.isSuperAdmin);

  if (socket.handshake.auth?.token) {
    try {
      const decoded = jwt.verify(socket.handshake.auth.token, process.env.JWT_SECRET);
      if (decoded?.id) {
        if (!socketUserId) socketUserId = decoded.id;
        if (decoded.role && !socketUserRole) socketUserRole = decoded.role;
        if (decoded.isAdmin || decoded.isSuperAdmin) socketIsAdmin = true;
      }
    } catch (_) {}
  }

  if (!socketUserRole) socketUserRole = 'buyer';

  const isCustomerCareUser =
    ['customer_care', 'customercare', 'customer', 'agent'].includes(socketUserRole) ||
    socketIsAdmin;

  if (socketUserId) {
    socket.join(`user-${socketUserId}`);
  }

  if (isCustomerCareUser) {
    socket.join('customer-care');
  }

  if (socketIsAdmin) {
    socket.join('support-admin');
  }

  socket.on('join_customer_care', () => {
    if (isCustomerCareUser) {
      socket.join('customer-care');
    }
  });

  socket.on('join_ticket', async (data) => {
    const ticketId = typeof data === 'string' ? data : data?.ticketId;
    if (!ticketId) return;
    try {
      const isObjectId = mongoose.Types.ObjectId.isValid(ticketId);
      const filter = isObjectId ? { _id: ticketId } : { ticketNumber: ticketId };
      const ticket = await Ticket.findOne(filter).lean();
      if (!ticket) {
        socket.emit('error', { message: 'Ticket not found' });
        return;
      }

      const uid = socketUserId?.toString();
      const isAdmin = socketUserRole === 'admin' || socketUserRole === 'superadmin' || !!socket.handshake.auth?.isAdmin || !!socket.handshake.auth?.isSuperAdmin;
      const isOwner = ticket.userId?.toString() === uid;
      const isLinkedSeller = ticket.metadata?.sellerId?.toString() === uid;
      const isAssignedCaptain = ticket.metadata?.captainId === uid || ticket.metadata?.captainHiredId === uid;
      const isAssignedAgent = ticket.assignedAgent?.agentId?.toString() === uid;
      const isResolver = ticket.resolvedBy?.userId?.toString() === uid;
      const isUnassigned = !ticket.assignedAgent?.agentId && ['open', 'pending'].includes(ticket.status);

      // Access to ticket conversation room is restricted:
      // Other agents CANNOT join room of a ticket claimed by another agent!
      const isAllowed = isAdmin || isOwner || isLinkedSeller || isAssignedCaptain || isAssignedAgent || isResolver || isUnassigned;

      if (!isAllowed) {
        socket.emit('ticket_access_denied', {
          ticketId,
          message: 'Access denied: You are not authorized to view this ticket conversation.',
        });
        return;
      }

      socket.join(`ticket_${ticket._id}`);
      const messages = await Message.find({ ticketId: ticket._id })
        .sort({ createdAt: 1 }).limit(50).lean();
      socket.emit('joined', { messages });
    } catch (e) {
      socket.emit('joined', { messages: [] });
    }
  });

  socket.on('send_message', async ({ ticketId, message }) => {
    if (!ticketId || !message?.trim()) return;
    try {
      const isObjectId = mongoose.Types.ObjectId.isValid(ticketId);
      const filter = isObjectId ? { _id: ticketId } : { ticketNumber: ticketId };
      const ticket = await Ticket.findOne(filter).lean();
      if (!ticket) return;

      const uid = socketUserId?.toString();
      const isAdmin = socketUserRole === 'admin' || socketUserRole === 'superadmin' || !!socket.handshake.auth?.isAdmin || !!socket.handshake.auth?.isSuperAdmin;
      const isOwner = ticket.userId?.toString() === uid;
      const isLinkedSeller = ticket.metadata?.sellerId?.toString() === uid;
      const isAssignedCaptain = ticket.metadata?.captainId === uid || ticket.metadata?.captainHiredId === uid;
      const isAssignedAgent = ticket.assignedAgent?.agentId?.toString() === uid;

      const isAgentRole = ['agent', 'customer_care', 'customercare', 'customer'].includes(socketUserRole);
      if (isAgentRole && !isAdmin && !isAssignedAgent) {
        socket.emit('error', { message: 'You must pick/claim this ticket before sending messages to the user.' });
        return;
      }

      if (!isAdmin && !isOwner && !isLinkedSeller && !isAssignedCaptain && !isAssignedAgent) {
        socket.emit('error', { message: 'Unauthorized to send message on this ticket.' });
        return;
      }

      const { userMsg, aiMsg } = await handleIncomingMessage({
        ticketId: ticket._id,
        senderId: socketUserId,
        senderRole: socketUserRole,
        senderName: socketUserName,
        message,
      });
      io.to(`ticket_${ticket._id}`).emit('new_message', { message: userMsg });
      if (aiMsg) {
        setTimeout(() => {
          io.to(`ticket_${ticket._id}`).emit('new_message', { message: aiMsg });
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

  // WebRTC Voice Calling Socket Handlers
  registerWebRTCSocketHandlers(io, socket, { socketUserId, socketUserName, socketUserRole });
  // â”€â”€ End Support Chat â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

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
app.use(notFoundHandler);

// Centralized error handler
app.use(errorHandler);

// ------------------------------
// Server start
const PORT = process.env.PORT || 5000;
const HOST = process.env.HOST || '0.0.0.0';
server.listen(PORT, HOST, () => {
  console.log(` Server running on http://${HOST}:${PORT}`);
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

try {
  startAbandonedBookingWorker();
} catch (e) {
  console.error('[Cron] Failed to start abandoned booking worker:', e.message);
}
