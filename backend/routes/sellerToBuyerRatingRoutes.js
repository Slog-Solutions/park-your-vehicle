/**
 * @openapi
 * tags:
 *   - name: Seller→Buyer Rating
 *
 * /api/seller-rating/rate-buyer:
 *   post:
 *     tags: [Seller→Buyer Rating]
 *     security:
 *       - bearerAuth: []
 *     summary: Rate a buyer
 *
 * /api/seller-rating/buyer-rating/{buyerId}:
 *   get:
 *     tags: [Seller→Buyer Rating]
 *     summary: Get buyer rating
 *
 * /api/seller-rating/buyer-comments/{buyerId}:
 *   get:
 *     tags: [Seller→Buyer Rating]
 *     summary: Get comments for a buyer
 */


import express from "express";
import { protect } from "../middleware/auth.js";
import { validate } from "../middleware/validation.js";
import {
  rateBuyerSchema,
  buyerRatingParamsSchema,
  bookingRatingParamsSchema
} from "../schemas/sellerToBuyerRating/index.js";
import { rateBuyer, getBuyerRating, getBuyerComments, getRatingByBookingId } from "../controllers/sellerToBuyerRatingController.js";


const router = express.Router();

router.post("/rate-buyer", protect, validate({ body: rateBuyerSchema }), rateBuyer);
router.get("/buyer-rating/:buyerId", validate({ params: buyerRatingParamsSchema }), getBuyerRating);
router.get("/buyer-comments/:buyerId", validate({ params: buyerRatingParamsSchema }), getBuyerComments);
// router.get("/rating/:bookingId", protect, getRatingByBookingId)
router.get("/rating/:bookingId", protect, validate({ params: bookingRatingParamsSchema }), getRatingByBookingId);
export default router;
