// backend/controllers/payout.controller.js
import * as payoutService from '../services/payout.service.js';

export const getSellerPayoutPanel = async (req, res) => {
  try {
    const { panel } = await payoutService.getSellerPayoutPanel({
      user: req.user,
      query: req.query,
    });
    return res.status(200).json({ success: true, panel });
  } catch (error) {
    return res.status(error.status || 400).json({ success: false, message: error.message });
  }
};

export const getSuperAdminPayInPanel = async (req, res) => {
  try {
    const result = await payoutService.getSuperAdminPayInPanel({
      query: req.query,
    });
    return res.status(200).json({
      success: true,
      period: result.period,
      totals: result.totals,
      sellers: result.sellers,
    });
  } catch (error) {
    return res.status(error.status || 400).json({ success: false, message: error.message });
  }
};

export const getSuperAdminSellerPayInDetails = async (req, res) => {
  try {
    const { panel } = await payoutService.getSuperAdminSellerPayInDetails({
      sellerId: req.params.sellerId,
      query: req.query,
    });
    return res.status(200).json({ success: true, panel });
  } catch (error) {
    return res.status(error.status || 400).json({ success: false, message: error.message });
  }
};

export const recordSellerPayout = async (req, res) => {
  try {
    const result = await payoutService.recordSellerPayout({
      user: req.user,
      body: req.body,
    });
    return res.status(201).json({
      success: true,
      message: result.message,
      settlement: result.settlement,
      panel: result.panel,
    });
  } catch (error) {
    const status = error.status || 500;
    return res.status(status).json({ success: false, message: error.message });
  }
};

export const previewWeeklySellerPayouts = async (req, res) => {
  try {
    const { preview } = await payoutService.previewWeeklySellerPayouts({
      query: req.query,
    });
    return res.status(200).json({ success: true, preview });
  } catch (error) {
    return res.status(error.status || 400).json({ success: false, message: error.message });
  }
};

export const recordWeeklySellerPayouts = async (req, res) => {
  try {
    const result = await payoutService.recordWeeklySellerPayouts({
      user: req.user,
      body: req.body,
    });
    return res.status(201).json({
      success: true,
      message: result.message,
      batchId: result.batchId,
      settlements: result.settlements,
      preview: result.preview,
    });
  } catch (error) {
    const status = error.status || 500;
    return res.status(status).json({
      success: false,
      message: error.message,
      ...(error.preview ? { preview: error.preview } : {}),
    });
  }
};

export const getSellerBookingsPayouts = async (req, res) => {
  try {
    const { bookings } = await payoutService.getSellerBookingsPayouts({
      user: req.user,
    });
    return res.status(200).json({ success: true, bookings });
  } catch (error) {
    console.error('getSellerBookingsPayouts error:', error);
    return res.status(500).json({
      success: false,
      message: 'Server error',
      error: error.message,
    });
  }
};
