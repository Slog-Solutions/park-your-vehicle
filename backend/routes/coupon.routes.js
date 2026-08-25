import express from 'express'
import { protect } from '../middlewares/auth.js'
import { applyCoupon, createCoupon, deleteCoupon, getAvailableCoupons, getCoupon, toggleCouponStatus, updateCoupon } from '../controllers/coupon.controller.js'

const router = express.Router()

//for user
router.get("/available", protect, getAvailableCoupons);
router.post("/apply-coupon", protect, applyCoupon)
router.put("/update-coupon/:id", protect, updateCoupon)

// for admin
router.post("/create-coupon", protect, createCoupon)
router.get("/get-coupon",protect,getCoupon)
router.delete("/delete-coupon/:id",protect,deleteCoupon)
router.patch("/:id/toggle-coupon", protect, toggleCouponStatus)



export default router