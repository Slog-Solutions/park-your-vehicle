import mongoose from "mongoose";

const feeSchema = new mongoose.Schema(
  {
    amount: {
      type: Number,
      required: true,
    },

    discountType: {
      type: String,
      enum: ["flat", "percentage"],
      default: "flat",
    },

    discountValue: {
      type: Number,
      default: 0,
    },
  },
  { _id: false }
);

const statePricingSchema = new mongoose.Schema(
  {
state: {
  type: String,
  required: true,
  unique: true,
  lowercase: true,
  trim: true      
},

    convenienceFee: feeSchema,
    handlingFee: feeSchema,
    lateFee: feeSchema,

    gstPercent: {
      type: Number,
      default: 0,
    },
  },
  { timestamps: true }
);

export const StatePricing = mongoose.model("StatePricing", statePricingSchema);