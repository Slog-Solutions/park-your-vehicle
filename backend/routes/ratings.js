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
import { protect } from '../middleware/auth.js';
import { validate } from '../middleware/validation.js';
import {
  createRatingSchema,
  getRatingsForUserSchema,
  getRatingsForParkingSchema
} from '../schemas/rating/index.js';
import { createRating, getRatingsForUser,getRatingsForParking } from '../controllers/rating.js';

const router = express.Router();

router.post('/', protect, validate({ body: createRatingSchema }), createRating);
router.get('/user/:userId', protect, validate({ params: getRatingsForUserSchema }), getRatingsForUser);
router.get('/parking/:parkingSpaceId', validate({ params: getRatingsForParkingSchema }), getRatingsForParking);




export default router;
 