import express from 'express';
import { protect } from '../middlewares/auth.js';
import { cacheMiddleware } from '../middlewares/cache.js';
import {
  applyCoupon,
  createCoupon,
  deleteCoupon,
  getAvailableCoupons,
  getCoupon,
  toggleCouponStatus,
  updateCoupon,
} from '../controllers/coupon.controller.js';

const router = express.Router();

// For user (cached for 5 minutes)
router.get("/available", protect, cacheMiddleware(300, { prefix: 'coupons:available' }), getAvailableCoupons);
router.post("/apply-coupon", protect, applyCoupon);
router.put("/update-coupon/:id", protect, updateCoupon);

// For admin
router.post("/create-coupon", protect, createCoupon);
router.get("/get-coupon", protect, getCoupon);
router.delete("/delete-coupon/:id", protect, deleteCoupon);
router.patch("/:id/toggle-coupon", protect, toggleCouponStatus);

export default router;
