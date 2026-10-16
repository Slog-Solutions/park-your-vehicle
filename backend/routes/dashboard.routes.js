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
import { 
  getProviderStats, 
  getProviderSpaceStats,
  getProviderDeepAnalytics,
} from '../controllers/dashboard.controller.js';

const router = express.Router();

// Get provider dashboard statistics
router.get('/provider-stats', protect, getProviderStats);

// Get provider deep analytics (with ?timeframe=today|7d|30d|all and ?spaceId=...)
router.get('/deep-analytics', protect, getProviderDeepAnalytics);

// Get stats for a selected parking space by ID
router.get('/provider-stats/:spaceId', protect, getProviderSpaceStats);

export default router;
