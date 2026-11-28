import { Coupon } from "../models/coupon.model.js";
import { clearCachePattern } from "../middlewares/cache.js";
import { logger } from '../utils/logger.js';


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

  discountValue: Number(discountValue),

  maxDiscountAmount:
    discountType === "percentage"
      ? maxDiscountAmount
        ? Number(maxDiscountAmount)
        : null
      : null,

  minimumOrderAmount: minimumOrderAmount
    ? Number(minimumOrderAmount)
    : 0,

  usageLimit: usageLimit ? Number(usageLimit) : null,

  validFrom,
  validTill,
});

    await clearCachePattern("coupons:available*");
    return res.status(201).json({
      success: true,
      message: "Coupon created",
      data: coupon,
    });
  } catch (err) {
    logger.error("Error:", err);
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
    logger.error("Error:", err);
    return res.status(500).json({
      success: false,
      message: "Server error",
    });
  }
};

export const getAvailableCoupons = async (req, res) => {
  try {
    const { vehicleNumber } = req.query;

    if (!vehicleNumber) {
      return res.status(400).json({
        success: false,
        message: "vehicleNumber is required",
      });
    }

    const normalizedVehicle = vehicleNumber
      .replace(/\s+/g, "")
      .toUpperCase();

    const coupons = await Coupon.find({
      isActive: true,
    });

    const validCoupons = coupons.filter((coupon) => {
      return (
        coupon.isValidNow() &&
        !coupon.isUsedByVehicle(normalizedVehicle)
      );
    });

    return res.status(200).json({
      success: true,
      data: validCoupons,
    });
  } catch (err) {
    logger.error(err);
    return res.status(500).json({
      success: false,
      message: "Failed to fetch coupons",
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
    await clearCachePattern("coupons:available*");

    return res.status(200).json({
      success: true,
      message: `Coupon ${
        coupon.isActive ? "activated" : "deactivated"
      }`,
    });
  } catch (err) {
    logger.error("Error:", err);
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

    await clearCachePattern("coupons:available*");
    return res.status(200).json({
      success: true,
      message: "Coupon deleted",
    });
  } catch (err) {
    logger.error("Error:", err);
    return res.status(500).json({
      success: false,
      message: "Server error",
    });
  }
};


// ✅ APPLY COUPON
export const applyCoupon = async (req, res) => {
  try {
    const { code, totalAmount, vehicleNumber } = req.body;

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
      coupon.validateCoupon(vehicleNumber, totalAmount);
    } catch (err) {
      return res.status(400).json({
        success: false,
        message: err.message,
      });
    }

    const discount = coupon.calculateDiscount(totalAmount);

    return res.status(200).json({
      success: true,
      data: {
        originalAmount: totalAmount,
        finalAmount: totalAmount - discount,
        discount,
        couponCode: coupon.code,
        couponId: coupon._id,
      },
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: "Server error" });
  }
};

// MARK COUPON USED
export const markCouponUsed = async (userId, couponId, vehicleNumber) => {
  try {
    if (!couponId) return;

    await Coupon.findByIdAndUpdate(couponId, {
      $inc: { usedCount: 1 },
      $push: {
        usedBy: {
          user: userId,
          vehicleNumber: vehicleNumber.toUpperCase(),
          usedAt: new Date(),
        },
      },
    });
  } catch (err) {
    logger.error("Coupon usage update failed:", err);
  }
};

// update coupon
export const updateCoupon = async (req, res) => {
  try {
    const { id } = req.params;

    const {
      discountType,
      discountValue,
      maxDiscountAmount,
      minimumOrderAmount,
      usageLimit,
      ...rest
    } = req.body;

    const updatedData = {
      ...rest,

      // ✅ ensure number types
      discountValue: Number(discountValue),

      minimumOrderAmount: minimumOrderAmount
        ? Number(minimumOrderAmount)
        : 0,

      usageLimit: usageLimit ? Number(usageLimit) : null,

      // ✅ IMPORTANT FIX
      maxDiscountAmount:
        discountType === "percentage"
          ? maxDiscountAmount
            ? Number(maxDiscountAmount)
            : null
          : null,

      discountType,
    };

    const coupon = await Coupon.findByIdAndUpdate(id, updatedData, {
      new: true,
    });

    if (!coupon) {
      return res.status(404).json({
        success: false,
        message: "Coupon not found",
      });
    }

    await clearCachePattern("coupons:available*");
    return res.status(200).json({
      success: true,
      message: "Coupon updated",
      data: coupon,
    });
  } catch (err) {
    logger.error(err);
    return res.status(500).json({
      success: false,
      message: "Server error",
    });
  }
};