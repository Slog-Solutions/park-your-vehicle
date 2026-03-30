import { StatePricing } from "../models/statePricing.model.js";


 const calculateFee = (fee, baseAmount) => {
  if (!fee) return 0;

  let feeAmount = fee.amount;

  // If percentage → apply on baseAmount
  if (fee.type === "percentage") {
    feeAmount = (baseAmount * fee.amount) / 100;
  }

  let discount = 0;

  if (fee.discountType === "percentage") {
    discount = (feeAmount * fee.discountValue) / 100;
  } else {
    discount = fee.discountValue;
  }

  const finalFee = feeAmount - discount;

  return Math.max(0, Number(finalFee.toFixed(2)));
};

export const upsertStatePricing = async (req, res) => {
  let {
    state,
    convenienceFee,
    handlingFee,
    lateFee,
    gstPercent,
  } = req.body;

  if (!state) {
    return res.status(400).json({
      success: false,
      message: "State is required",
    });
  }

  // ✅ 🔥 FIX: normalize state
  state = state.toLowerCase().trim();

  const validateFee = (fee, name) => {
    if (!fee || fee.amount === undefined) {
      throw new Error(`${name} amount is required`);
    }

    if (fee.amount < 0) {
      throw new Error(`${name} must be >= 0`);
    }

    if (!["flat", "percentage"].includes(fee.discountType)) {
      throw new Error(`${name} discount type invalid`);
    }

    if (fee.discountValue < 0) {
      throw new Error(`${name} discount must be >= 0`);
    }
  };

  try {
    validateFee(convenienceFee, "Convenience fee");
    validateFee(handlingFee, "Handling fee");
    validateFee(lateFee, "Late fee");

    const config = await StatePricing.findOneAndUpdate(
      { state }, // ✅ now always lowercase
      {
        state,
        convenienceFee,
        handlingFee,
        lateFee,
        gstPercent,
      },
      {
        new: true,
        upsert: true,
      }
    );

    res.status(200).json({
      success: true,
      message: "State pricing saved",
      data: config,
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      message: error.message,
    });
  }
};