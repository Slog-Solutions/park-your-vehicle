/**
 * @openapi
 * tags:
 *   - name: Dashboard
 *     description: Provider dashboard analytics
 *
 * /api/dashboard/provider-stats:
 *   get:
 *     tags: [Dashboard]
 *     security:
 *       - bearerAuth: []
 *     summary: Get booking and earning statistics
 */

import express from 'express';
import { protect } from '../middlewares/auth.js';
import { cacheMiddleware } from '../middlewares/cache.js';
import { 
  getProviderStats, 
  getProviderSpaceStats,
  getProviderDeepAnalytics,
} from '../controllers/dashboard.controller.js';

const router = express.Router();

// Cache for 60 seconds per provider/seller
const dashboardCache = cacheMiddleware(60, { userSpecific: true, prefix: 'dashboard' });

// Get provider dashboard statistics
router.get('/provider-stats', protect, dashboardCache, getProviderStats);

// Get provider deep analytics (with ?timeframe=today|7d|30d|all and ?spaceId=...)
router.get('/deep-analytics', protect, dashboardCache, getProviderDeepAnalytics);

// Get stats for a selected parking space by ID
router.get('/provider-stats/:spaceId', protect, dashboardCache, getProviderSpaceStats);

export default router;
