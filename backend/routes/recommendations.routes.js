import express from 'express';
import { protect } from '../middlewares/auth.js';
import { getUserRecommendations } from '../controllers/recommendations.controller.js';

const router = express.Router();

/**
 * GET /api/recommendations
 * Returns recommended parking spaces for the logged-in user.
 * Optional query params:
 *   lat - user location latitude
 *   lng - user location longitude
 *   radius - optional nearby radius in meters (default 5000)
 * The Flutter app can call this endpoint on home page load to show "book again" or location-aware suggestions.
 */
router.get('/', protect, getUserRecommendations);

export default router;
