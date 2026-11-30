import { StatePricing } from "../models/statePricing.model.js";
import { getRedisClient } from "../config/redis.js";

const clearStatePricingCache = async (state) => {
  const redis = getRedisClient();
  if (redis && redis.status === 'ready') {
    try {
      const ops = [redis.del('cache:/api/statepricing'), redis.del('cache:/api/statepricing/')];
      if (state) ops.push(redis.del(`cache:/api/statepricing/${state}`));
      await Promise.race([
        Promise.all(ops),
        new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 500)),
      ]);
    } catch (err) {}
  }
};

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

    // Clear cache so new pricing takes effect immediately
    await clearStatePricingCache(state);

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

export const getAllStatePricing = async (req, res) => {
  try {
    const data = await StatePricing.find().sort({ createdAt: -1 });

    res.status(200).json({
      success: true,
      data,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Failed to fetch state pricing",
    });
  }
};

export const getStatePricingByState = async (req, res) => {
  try {
    const state = req.params.state.toLowerCase().trim();

    const data = await StatePricing.findOne({ state }).lean();

    if (!data) {
      return res.status(404).json({
        success: false,
        message: "State not found",
      });
    }

    res.status(200).json({
      success: true,
      data,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Error fetching state pricing",
    });
  }
};

export const deleteStatePricing = async (req, res) => {
  try {
    const { id } = req.params;

    const deleted = await StatePricing.findByIdAndDelete(id);

    if (!deleted) {
      return res.status(404).json({
        success: false,
        message: "State pricing not found",
      });
    }

    // Clear cache
    await clearStatePricingCache(deleted.state);

    res.status(200).json({
      success: true,
      message: "State pricing deleted",
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Delete failed",
    });
  }
};