import express from 'express'
import { protect } from '../middleware/auth.js'
import { validate } from '../middleware/validation.js'
import {
  applyCouponSchema,
  createCouponSchema,
  updateCouponSchema,
  couponParamsSchema
} from '../schemas/coupon/index.js'
import { applyCoupon, createCoupon, deleteCoupon, getAvailableCoupons, getCoupon, toggleCouponStatus, updateCoupon } from '../controllers/coupon.controller.js'

const router = express.Router()

//for user
router.get("/available", protect, getAvailableCoupons);
router.post("/apply-coupon", protect, validate({ body: applyCouponSchema }), applyCoupon)
router.put("/update-coupon/:id", protect, validate(updateCouponSchema), updateCoupon)

// for admin
router.post("/create-coupon", protect, validate({ body: createCouponSchema }), createCoupon)
router.get("/get-coupon",protect,getCoupon)
router.delete("/delete-coupon/:id",protect,validate({ params: couponParamsSchema }),deleteCoupon)
router.patch("/:id/toggle-coupon", protect, validate({ params: couponParamsSchema }), toggleCouponStatus)

export default router