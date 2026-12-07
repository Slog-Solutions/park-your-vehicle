// backend/tests/helpers/testApp.js
// Lightweight Express app for integration tests — no Redis, BullMQ, crons, or Socket.IO.
import express from 'express';
import cookieParser from 'cookie-parser';
import { sanitizeRequest, defaultEmptyBody } from '../../middlewares/expressCompat.js';

// Routes
import authRoutes from '../../routes/auth.routes.js';
import bookingRoutes from '../../routes/booking.routes.js';
import parkingRoutes from '../../routes/parking.routes.js';
import paymentRoutes from '../../routes/payment.routes.js';
import couponRoutes from '../../routes/coupon.routes.js';
import termsConditionsRoutes from '../../routes/termsConditions.routes.js';
import userTermRoutes from '../../routes/userTerm.routes.js';
import ratingsRoutes from '../../routes/ratings.routes.js';
import bannerRoutes from '../../routes/banner.routes.js';
import statsRoutes from '../../routes/stats.routes.js';
import enquiryRoutes from '../../routes/enquiry.routes.js';

// Error handler
import { notFoundHandler, errorHandler } from '../../middlewares/error.middleware.js';
import { correlationIdMiddleware } from '../../middlewares/correlationId.middleware.js';
import { httpLogger } from '../../middlewares/pinoHttp.middleware.js';

export const createTestApp = () => {
  const app = express();

  // Correlation ID & Pino-HTTP request logger
  app.use(correlationIdMiddleware);
  app.use(httpLogger);

  // Raw body for webhook signature verification (must be before json parser, same as index.js:234)
  app.use('/api/payment/webhook', express.raw({ type: 'application/json' }));

  // Body parsing
  app.use(express.json());
  app.use(express.urlencoded({ extended: true }));
  app.use(cookieParser());
  app.use(defaultEmptyBody);
  app.use(sanitizeRequest());

  // Routes
  app.use('/api/auth', authRoutes);
  app.use('/api/booking', bookingRoutes);
  app.use('/api/parking', parkingRoutes);
  app.use('/api/payment', paymentRoutes);
  app.use('/api/coupon', couponRoutes);
  app.use('/api/terms-conditions', termsConditionsRoutes);
  app.use('/api/user-terms', userTermRoutes);
  app.use('/api/ratings', ratingsRoutes);
  app.use('/api/banner', bannerRoutes);
  app.use('/api/stats', statsRoutes);
  app.use('/api/enquiries', enquiryRoutes);

  // Health check
  app.get('/health', (req, res) => res.json({ status: 'ok' }));

  // Error handling
  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
};
