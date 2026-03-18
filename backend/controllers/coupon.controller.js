import { Coupon } from "../models/coupon.model.js";


//  CREATE COUPON
export const createCoupon = async (req, res) => {
  try {
    const {
      code,
      title,
      description,
      discountType,
      discountValue,
      maxDiscountAmount,
      minimumOrderAmount,
      usageLimit,
      validFrom,
      validTill,
    } = req.body;

    if (!code || !discountType || !discountValue || !validFrom || !validTill) {
      return res.status(400).json({
        success: false,
        message: "Required fields missing",
      });
    }

    const existing = await Coupon.findOne({
      code: code.toUpperCase(),
    });

    if (existing) {
      return res.status(400).json({
        success: false,
        message: "Coupon already exists",
      });
    }

    const coupon = await Coupon.create({
      code,
      title,
      description,
      discountType,
      discountValue,
      maxDiscountAmount,
      minimumOrderAmount,
      usageLimit,
      validFrom,
      validTill,
    });

    return res.status(201).json({
      success: true,
      message: "Coupon created",
      data: coupon,
    });
  } catch (err) {
    console.error("Error:", err);
    return res.status(500).json({
      success: false,
      message: "Server error",
    });
  }
};

//GET ALL COUPONS
export const getCoupon = async (req, res) => {
  try {
    const coupons = await Coupon.find().sort({ createdAt: -1 });

    return res.status(200).json({
      success: true,
      message: "Coupons fetched successfully",
      count: coupons.length,
      data: coupons,
    });
  } catch (err) {
    console.error("Error:", err);
    return res.status(500).json({
      success: false,
      message: "Server error",
    });
  }
};


// TOGGLE STATUS
export const toggleCouponStatus = async (req, res) => {
  try {
    const { id } = req.params;

    const coupon = await Coupon.findById(id);

    if (!coupon) {
      return res.status(404).json({
        success: false,
        message: "Coupon not found",
      });
    }

    coupon.isActive = !coupon.isActive;
    await coupon.save();

    return res.status(200).json({
      success: true,
      message: `Coupon ${
        coupon.isActive ? "activated" : "deactivated"
      }`,
    });
  } catch (err) {
    console.error("Error:", err);
    return res.status(500).json({
      success: false,
      message: "Server error",
    });
  }
};


//  DELETE COUPON
export const deleteCoupon = async (req, res) => {
  try {
    const { id } = req.params;

    const coupon = await Coupon.findByIdAndDelete(id);

    if (!coupon) {
      return res.status(404).json({
        success: false,
        message: "Coupon not found",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Coupon deleted",
    });
  } catch (err) {
    console.error("Error:", err);
    return res.status(500).json({
      success: false,
      message: "Server error",
    });
  }
};


// ✅ APPLY COUPON
export const applyCoupon = async (req, res) => {
  try {
    const { code, totalAmount } = req.body;
    const userId = req.user._id;

    if (!code || !totalAmount) {
      return res.status(400).json({
        success: false,
        message: "Coupon code and total amount are required",
      });
    }

    const coupon = await Coupon.findOne({
      code: code.toUpperCase(),
    });

    if (!coupon) {
      return res.status(404).json({
        success: false,
        message: "Invalid coupon",
      });
    }

    try {
      coupon.validateCoupon(userId, totalAmount);
    } catch (err) {
      return res.status(400).json({
        success: false,
        message: err.message,
      });
    }

    const discount = coupon.calculateDiscount(totalAmount);
    const finalAmount = Math.max(totalAmount - discount, 0);

    return res.status(200).json({
      success: true,
      data: {
        originalAmount: totalAmount,
        finalAmount,
        discount,
        couponCode: coupon.code,
        couponId: coupon._id,
      },
    });
  } catch (err) {
    console.error("Error:", err);
    return res.status(500).json({
      success: false,
      message: "Server error while applying coupon",
    });
  }
};

// MARK COUPON USED
export const markCouponUsed = async (userId, couponId) => {
  try {
    if (!couponId) return;

    await Coupon.findByIdAndUpdate(couponId, {
      $inc: { usedCount: 1 },
      $push: {
        usedBy: {
          user: userId,
          usedAt: new Date(),
        },
      },
    });
  } catch (err) {
    console.error("Coupon usage update failed:", err);
  }
};