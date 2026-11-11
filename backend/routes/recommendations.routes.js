import express from 'express';
import { protect } from '../middlewares/auth.js';
import { cacheMiddleware } from '../middlewares/cache.js';
import { getUserRecommendations } from '../controllers/recommendations.controller.js';

const router = express.Router();

/**
 * GET /api/recommendations
 * Returns recommended parking spaces for the logged-in user.
 * Optional query params:
 *   lat - user location latitude
 *   lng - user location longitude
 *   radius - optional nearby radius in meters (default 5000)
 * Cached per user for 5 minutes (300 seconds).
 */
router.get('/', protect, cacheMiddleware(300, { userSpecific: true, prefix: 'recommendations' }), getUserRecommendations);

export default router;
