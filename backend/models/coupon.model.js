import mongoose from "mongoose";

const couponSchema = new mongoose.Schema(
  {
    code: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      trim: true,
    },

    title: {
      type: String,
      default: "",
    },

    description: {
      type: String,
      default: "",
    },

    discountType: {
      type: String,
      enum: ["percentage", "flat"],
      required: true,
    },

    discountValue: {
      type: Number,
      required: true,
    },

    maxDiscountAmount: {
      type: Number,
      default: null,
    },

    minimumOrderAmount: {
      type: Number,
      default: 0,
    },

    usageLimit: {
      type: Number,
      default: null,
    },

    usedCount: {
      type: Number,
      default: 0,
    },

    usedBy: [
      {
        user: {
          type: mongoose.Schema.Types.ObjectId,
          ref: "ParkFinderSecondUser",
        },
            email: {
      type: String,
      default: null,
    },
    phone: {
      type: String,
      default: null,
    },
        usedAt: {
          type: Date,
          default: Date.now,
        },
      },
    ],

    validFrom: {
      type: Date,
      required: true,
    },

    validTill: {
      type: Date,
      required: true,
    },

    isActive: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
  }
);

//
// ✅ INDEXES
//
couponSchema.index({ code: 1 });
couponSchema.index({ validFrom: 1, validTill: 1 });
couponSchema.index({ "usedBy.user": 1 });

//
// ✅ METHODS (FIXED)
//

// 🔹 Check validity
couponSchema.methods.isValidNow = function () {
  const now = new Date();
  return this.isActive && now >= this.validFrom && now <= this.validTill;
};

// 🔹 Check if user already used
couponSchema.methods.isUsedByUser = function (userId, email, phone) {
  return this.usedBy.some((entry) => {
    return (
      (userId && entry.user?.toString() === userId.toString()) ||
      (email && entry.email === email) ||
      (phone && entry.phone === phone)
    );
  });
};

// 🔹 Usage limit
couponSchema.methods.isUsageLimitReached = function () {
  if (!this.usageLimit) return false;
  return this.usedCount >= this.usageLimit;
};

// 🔹 Validate coupon
couponSchema.methods.validateCoupon = function (userId, totalAmount, email, phone) {
  if (!this.isValidNow()) {
    throw new Error("Coupon expired");
  }

  if (this.isUsedByUser(userId, email, phone)) {
    throw new Error("Coupon already used");
  }

  if (this.isUsageLimitReached()) {
    throw new Error("Coupon usage limit reached");
  }

  if (totalAmount < this.minimumOrderAmount) {
    throw new Error(`Minimum order amount is ₹${this.minimumOrderAmount}`);
  }

  return true;
};

// 🔹 Calculate discount
couponSchema.methods.calculateDiscount = function (amount) {
  let discount = 0;

  if (this.discountType === "percentage") {
    discount = (amount * this.discountValue) / 100;

    if (this.maxDiscountAmount) {
      discount = Math.min(discount, this.maxDiscountAmount);
    }
  } else {
    discount = this.discountValue;
  }

  return Math.round(discount);
};

//
// ✅ EXPORT
//
export const Coupon =
  mongoose.models.Coupon || mongoose.model("Coupon", couponSchema);