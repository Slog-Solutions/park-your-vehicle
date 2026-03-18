import express from 'express'
import { protect } from '../middleware/auth.js'
import { applyCoupon, createCoupon, deleteCoupon, getCoupon, toggleCouponStatus } from '../controllers/coupon.controller.js'

const router = express.Router()

router.post("/create-coupon", protect, createCoupon)
router.get("/get-coupon",protect,getCoupon)
router.delete("/delete-coupon/:id",protect,deleteCoupon)
router.patch("/:id/toggle-coupon", protect, toggleCouponStatus)
router.post("/apply-coupon", protect, applyCoupon)


export default router