/**
 * @openapi
 * tags:
 *   - name: Ratings
 *     description: User ratings system
 *
 * /api/ratings:
 *   post:
 *     tags: [Ratings]
 *     security:
 *       - bearerAuth: []
 *     summary: Create rating
 *
 * /api/ratings/user/{userId}:
 *   get:
 *     tags: [Ratings]
 *     summary: Get ratings for a user
 */

// backend/routes/ratings.js
import express from 'express';
import { protect } from '../middlewares/auth.js';
import { cacheMiddleware } from '../middlewares/cache.js';
import { createRating, getRatingsForUser, getRatingsForParking } from '../controllers/rating.controller.js';

const router = express.Router();

router.post('/', protect, createRating);
router.get('/user/:userId', protect, getRatingsForUser);
router.get('/parking/:parkingSpaceId', cacheMiddleware(600, { prefix: 'ratings:parking' }), getRatingsForParking);

export default router;
