// backend/controllers/partner.js
import * as partnerService from '../services/partner.service.js';
import { logger } from '../utils/logger.js';

export const partnerHealth = async (req, res) => {
  const result = await partnerService.partnerHealth({ partner: req.partner });
  return res.status(200).json(result);
};

export const getPartnerParkingSpaces = async (req, res) => {
  try {
    const result = await partnerService.getPartnerParkingSpaces({
      query: req.query,
      protocol: req.protocol,
      host: req.get('host'),
    });
    return res.status(200).json(result);
  } catch (error) {
    logger.error('[getPartnerParkingSpaces] error', error);
    if (error.status) {
      return res.status(error.status).json({ message: error.message });
    }
    return res.status(500).json({
      message: 'Failed to get parking spaces',
      error: error.message,
    });
  }
};

export const getPartnerParkingSpaceById = async (req, res) => {
  try {
    const result = await partnerService.getPartnerParkingSpaceById({
      spaceId: req.params.spaceId,
      protocol: req.protocol,
      host: req.get('host'),
    });
    return res.status(200).json(result);
  } catch (error) {
    logger.error('[getPartnerParkingSpaceById] error', error);
    if (error.status) {
      return res.status(error.status).json({ message: error.message });
    }
    return res.status(500).json({
      message: 'Failed to get parking space',
      error: error.message,
    });
  }
};

export const getPartnerParkingAvailability = async (req, res) => {
  try {
    const result = await partnerService.getPartnerParkingAvailability({
      spaceId: req.params.spaceId,
      startTime: req.query.startTime,
      endTime: req.query.endTime,
    });
    return res.status(200).json(result);
  } catch (error) {
    logger.error('[getPartnerParkingAvailability] error', error);
    if (error.status) {
      return res.status(error.status).json({ message: error.message });
    }
    return res.status(500).json({
      message: 'Failed to get availability',
      error: error.message,
    });
  }
};

export const quotePartnerBooking = async (req, res) => {
  try {
    const { parkingSpaceId, startTime, endTime } = req.body;
    const result = await partnerService.quotePartnerBooking({
      parkingSpaceId,
      startTime,
      endTime,
    });
    return res.status(200).json(result);
  } catch (error) {
    logger.error('[quotePartnerBooking] error', error);
    if (error.status) {
      return res.status(error.status).json({ message: error.message });
    }
    return res.status(500).json({
      message: 'Failed to quote booking',
      error: error.message,
    });
  }
};

export const createPartnerBooking = async (req, res) => {
  try {
    const idempotencyKey =
      req.headers['idempotency-key'] || req.body.idempotencyKey;
    const wrapped = await partnerService.createPartnerBooking({
      partner: req.partner,
      idempotencyKey,
      body: req.body,
    });
    return res.status(wrapped.statusCode).json(wrapped.body);
  } catch (error) {
    logger.error('[createPartnerBooking] error', error);
    if (error.status) {
      return res.status(error.status).json({ message: error.message });
    }
    return res.status(500).json({
      message: 'Failed to create booking',
      error: error.message,
    });
  }
};

export const listPartnerBookings = async (req, res) => {
  try {
    const result = await partnerService.listPartnerBookings({
      partnerId: req.partner.id,
      query: req.query,
    });
    return res.status(200).json(result);
  } catch (error) {
    logger.error('[listPartnerBookings] error', error);
    if (error.status) {
      return res.status(error.status).json({ message: error.message });
    }
    return res.status(500).json({
      message: 'Failed to list bookings',
      error: error.message,
    });
  }
};

export const getPartnerBookingById = async (req, res) => {
  try {
    const result = await partnerService.getPartnerBookingById({
      partnerId: req.partner.id,
      bookingId: req.params.bookingId,
    });
    return res.status(200).json(result);
  } catch (error) {
    logger.error('[getPartnerBookingById] error', error);
    if (error.status) {
      return res.status(error.status).json({ message: error.message });
    }
    return res.status(500).json({
      message: 'Failed to get booking',
      error: error.message,
    });
  }
};

export const cancelPartnerBooking = async (req, res) => {
  try {
    const result = await partnerService.cancelPartnerBooking({
      partner: req.partner,
      bookingId: req.params.bookingId,
    });
    return res.status(200).json(result);
  } catch (error) {
    logger.error('[cancelPartnerBooking] error', error);
    if (error.status) {
      return res.status(error.status).json({ message: error.message });
    }
    return res.status(500).json({
      message: 'Failed to cancel booking',
      error: error.message,
    });
  }
};

export const extendPartnerBooking = async (req, res) => {
  try {
    const result = await partnerService.extendPartnerBooking({
      partnerId: req.partner.id,
      bookingId: req.params.bookingId,
      hours: req.body.hours,
    });
    return res.status(200).json(result);
  } catch (error) {
    logger.error('[extendPartnerBooking] error', error);
    if (error.status) {
      return res.status(error.status).json({ message: error.message });
    }
    return res.status(500).json({
      message: 'Failed to extend booking',
      error: error.message,
    });
  }
};

export const generatePartnerCheckinOtp = async (req, res) => {
  try {
    const result = await partnerService.generatePartnerCheckinOtp({
      partnerId: req.partner.id,
      bookingId: req.params.bookingId,
    });
    return res.status(200).json(result);
  } catch (error) {
    logger.error('[generatePartnerCheckinOtp] error', error);
    if (error.status) {
      return res.status(error.status).json({ message: error.message });
    }
    return res.status(500).json({
      message: 'Failed to generate check-in OTP',
      error: error.message,
    });
  }
};

export const verifyPartnerCheckinOtp = async (req, res) => {
  try {
    const result = await partnerService.verifyPartnerCheckinOtp({
      partnerId: req.partner.id,
      bookingId: req.params.bookingId,
      otp: req.body.otp,
    });
    return res.status(200).json(result);
  } catch (error) {
    logger.error('[verifyPartnerCheckinOtp] error', error);
    if (error.status) {
      return res.status(error.status).json({ message: error.message });
    }
    return res.status(500).json({
      message: 'Failed to verify check-in OTP',
      error: error.message,
    });
  }
};

export const generatePartnerCheckoutOtp = async (req, res) => {
  try {
    const result = await partnerService.generatePartnerCheckoutOtp({
      partnerId: req.partner.id,
      bookingId: req.params.bookingId,
    });
    return res.status(200).json(result);
  } catch (error) {
    logger.error('[generatePartnerCheckoutOtp] error', error);
    if (error.status) {
      return res.status(error.status).json({ message: error.message });
    }
    return res.status(500).json({
      message: 'Failed to generate checkout OTP',
      error: error.message,
    });
  }
};

export const verifyPartnerCheckoutOtp = async (req, res) => {
  try {
    const result = await partnerService.verifyPartnerCheckoutOtp({
      partner: req.partner,
      bookingId: req.params.bookingId,
      otp: req.body.otp,
    });
    return res.status(200).json(result);
  } catch (error) {
    logger.error('[verifyPartnerCheckoutOtp] error', error);
    if (error.status) {
      return res.status(error.status).json({ message: error.message });
    }
    return res.status(500).json({
      message: 'Failed to verify checkout OTP',
      error: error.message,
    });
  }
};

export const createPartnerPaymentOrder = async (req, res) => {
  try {
    const idempotencyKey =
      req.headers['idempotency-key'] || req.body.idempotencyKey;
    const wrapped = await partnerService.createPartnerPaymentOrder({
      partner: req.partner,
      idempotencyKey,
      body: req.body,
    });
    return res.status(wrapped.statusCode).json(wrapped.body);
  } catch (error) {
    logger.error('[createPartnerPaymentOrder] error', error);
    if (error.status) {
      return res.status(error.status).json({ message: error.message });
    }
    return res.status(500).json({
      message: 'Failed to create payment order',
      error: error.message,
    });
  }
};

export const verifyPartnerPayment = async (req, res) => {
  try {
    const result = await partnerService.verifyPartnerPayment({
      partner: req.partner,
      body: req.body,
    });
    return res.status(200).json(result);
  } catch (error) {
    logger.error('[verifyPartnerPayment] error', error);
    if (error.status) {
      return res.status(error.status).json({ message: error.message });
    }
    return res.status(500).json({
      message: 'Failed to verify payment',
      error: error.message,
    });
  }
};

export const getPartnerRefundByBooking = async (req, res) => {
  try {
    const result = await partnerService.getPartnerRefundByBooking({
      partnerId: req.partner.id,
      bookingId: req.params.bookingId,
    });
    return res.status(200).json(result);
  } catch (error) {
    logger.error('[getPartnerRefundByBooking] error', error);
    if (error.status) {
      return res.status(error.status).json({ message: error.message });
    }
    return res.status(500).json({
      message: 'Failed to get refund details',
      error: error.message,
    });
  }
};

export const createPartnerWebhookSubscription = async (req, res) => {
  try {
    const result = await partnerService.createPartnerWebhookSubscription({
      partnerId: req.partner.id,
      body: req.body,
    });
    return res.status(201).json(result);
  } catch (error) {
    logger.error('[createPartnerWebhookSubscription] error', error);
    if (error.status) {
      return res.status(error.status).json({ message: error.message });
    }
    return res.status(500).json({
      message: 'Failed to create webhook subscription',
      error: error.message,
    });
  }
};

export const deletePartnerWebhookSubscription = async (req, res) => {
  try {
    const result = await partnerService.deletePartnerWebhookSubscription({
      partnerId: req.partner.id,
      subId: req.params.id,
    });
    return res.status(200).json(result);
  } catch (error) {
    logger.error('[deletePartnerWebhookSubscription] error', error);
    if (error.status) {
      return res.status(error.status).json({ message: error.message });
    }
    return res.status(500).json({
      message: 'Failed to delete webhook subscription',
      error: error.message,
    });
  }
};
