/**
 * Booking Controller (Thinned in Phase 3A)
 * Delegates all booking domain operations to services/booking.service.js
 * Keeps 100% backward compatibility for routes and status codes.
 */
import * as bookingService from '../services/booking.service.js';
import { logger } from '../utils/logger.js';

export const holdSlot = async (req, res) => {
  try {
    const result = await bookingService.holdSlot(req);
    if (!result) {
      return res.status(500).json({ success: false, message: 'No result returned from booking service' });
    }
    return res.status(result.statusCode || 200).json(result.data);
  } catch (error) {
    logger.error('[Booking Controller] holdSlot error:', error);
    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.message || 'Server error',
      error: error.message
    });
  }
};

export const releaseSlot = async (req, res) => {
  try {
    const result = await bookingService.releaseSlot(req);
    if (!result) {
      return res.status(500).json({ success: false, message: 'No result returned from booking service' });
    }
    return res.status(result.statusCode || 200).json(result.data);
  } catch (error) {
    logger.error('[Booking Controller] releaseSlot error:', error);
    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.message || 'Server error',
      error: error.message
    });
  }
};

export const createBooking = async (req, res) => {
  const tStart = Date.now();
  try {
    const result = await bookingService.createBooking(req);
    const duration = Date.now() - tStart;
    logger.debug({ duration, statusCode: result?.statusCode || 200 }, '[Booking Controller] createBooking completed');
    if (!result) {
      return res.status(500).json({ success: false, message: 'No result returned from booking service' });
    }
    return res.status(result.statusCode || 200).json(result.data);
  } catch (error) {
    const duration = Date.now() - tStart;
    logger.error(`[Booking Controller] ❌ createBooking failed after ${duration}ms:`, error);
    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.message || 'Server error',
      error: error.message
    });
  }
};

export const createSellerWalkInBooking = async (req, res) => {
  try {
    const result = await bookingService.createSellerWalkInBooking(req);
    if (!result) {
      return res.status(500).json({ success: false, message: 'No result returned from booking service' });
    }
    return res.status(result.statusCode || 200).json(result.data);
  } catch (error) {
    logger.error('[Booking Controller] createSellerWalkInBooking error:', error);
    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.message || 'Server error',
      error: error.message
    });
  }
};

export const sendSellerCheckinOtp = async (req, res) => {
  try {
    const result = await bookingService.sendSellerCheckinOtp(req);
    if (!result) {
      return res.status(500).json({ success: false, message: 'No result returned from booking service' });
    }
    return res.status(result.statusCode || 200).json(result.data);
  } catch (error) {
    logger.error('[Booking Controller] sendSellerCheckinOtp error:', error);
    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.message || 'Server error',
      error: error.message
    });
  }
};

export const sendSellerCheckoutOtp = async (req, res) => {
  try {
    const result = await bookingService.sendSellerCheckoutOtp(req);
    if (!result) {
      return res.status(500).json({ success: false, message: 'No result returned from booking service' });
    }
    return res.status(result.statusCode || 200).json(result.data);
  } catch (error) {
    logger.error('[Booking Controller] sendSellerCheckoutOtp error:', error);
    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.message || 'Server error',
      error: error.message
    });
  }
};

export const getSellerCheckoutReadiness = async (req, res) => {
  try {
    const result = await bookingService.getSellerCheckoutReadiness(req);
    if (!result) {
      return res.status(500).json({ success: false, message: 'No result returned from booking service' });
    }
    return res.status(result.statusCode || 200).json(result.data);
  } catch (error) {
    logger.error('[Booking Controller] getSellerCheckoutReadiness error:', error);
    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.message || 'Server error',
      error: error.message
    });
  }
};

export const getMyBookings = async (req, res) => {
  try {
    const result = await bookingService.getMyBookings(req);
    if (!result) {
      return res.status(500).json({ success: false, message: 'No result returned from booking service' });
    }
    return res.status(result.statusCode || 200).json(result.data);
  } catch (error) {
    logger.error('[Booking Controller] getMyBookings error:', error);
    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.message || 'Server error',
      error: error.message
    });
  }
};

export const getProviderBookings = async (req, res) => {
  try {
    const result = await bookingService.getProviderBookings(req);
    if (!result) {
      return res.status(500).json({ success: false, message: 'No result returned from booking service' });
    }
    return res.status(result.statusCode || 200).json(result.data);
  } catch (error) {
    logger.error('[Booking Controller] getProviderBookings error:', error);
    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.message || 'Server error',
      error: error.message
    });
  }
};

export const updateBookingStatus = async (req, res) => {
  try {
    const result = await bookingService.updateBookingStatus(req);
    if (!result) {
      return res.status(500).json({ success: false, message: 'No result returned from booking service' });
    }
    return res.status(result.statusCode || 200).json(result.data);
  } catch (error) {
    logger.error('[Booking Controller] updateBookingStatus error:', error);
    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.message || 'Server error',
      error: error.message
    });
  }
};

export const getBookingById = async (req, res) => {
  try {
    const result = await bookingService.getBookingById(req);
    if (!result) {
      return res.status(500).json({ success: false, message: 'No result returned from booking service' });
    }
    return res.status(result.statusCode || 200).json(result.data);
  } catch (error) {
    logger.error('[Booking Controller] getBookingById error:', error);
    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.message || 'Server error',
      error: error.message
    });
  }
};

export const deleteById = async (req, res) => {
  try {
    const result = await bookingService.deleteById(req);
    if (!result) {
      return res.status(500).json({ success: false, message: 'No result returned from booking service' });
    }
    return res.status(result.statusCode || 200).json(result.data);
  } catch (error) {
    logger.error('[Booking Controller] deleteById error:', error);
    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.message || 'Server error',
      error: error.message
    });
  }
};

export const generateOTP = async (req, res) => {
  try {
    const result = await bookingService.generateOTP(req);
    if (!result) {
      return res.status(500).json({ success: false, message: 'No result returned from booking service' });
    }
    return res.status(result.statusCode || 200).json(result.data);
  } catch (error) {
    logger.error('[Booking Controller] generateOTP error:', error);
    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.message || 'Server error',
      error: error.message
    });
  }
};

export const verifyOTP = async (req, res) => {
  try {
    const result = await bookingService.verifyOTP(req);
    if (!result) {
      return res.status(500).json({ success: false, message: 'No result returned from booking service' });
    }
    return res.status(result.statusCode || 200).json(result.data);
  } catch (error) {
    logger.error('[Booking Controller] verifyOTP error:', error);
    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.message || 'Server error',
      error: error.message
    });
  }
};

export const verifySecondOtp = async (req, res) => {
  try {
    const result = await bookingService.verifySecondOtp(req);
    if (!result) {
      return res.status(500).json({ success: false, message: 'No result returned from booking service' });
    }
    return res.status(result.statusCode || 200).json(result.data);
  } catch (error) {
    logger.error('[Booking Controller] verifySecondOtp error:', error);
    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.message || 'Server error',
      error: error.message
    });
  }
};

export const extendBooking = async (req, res) => {
  try {
    const result = await bookingService.extendBooking(req);
    if (!result) {
      return res.status(500).json({ success: false, message: 'No result returned from booking service' });
    }
    return res.status(result.statusCode || 200).json(result.data);
  } catch (error) {
    logger.error('[Booking Controller] extendBooking error:', error);
    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.message || 'Server error',
      error: error.message
    });
  }
};

export const getMyAllPasses = async (req, res) => {
  try {
    const result = await bookingService.getMyAllPasses(req);
    if (!result) {
      return res.status(500).json({ success: false, message: 'No result returned from booking service' });
    }
    return res.status(result.statusCode || 200).json(result.data);
  } catch (error) {
    logger.error('[Booking Controller] getMyAllPasses error:', error);
    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.message || 'Server error',
      error: error.message
    });
  }
};

export const getMyPassDetails = async (req, res) => {
  try {
    const result = await bookingService.getMyPassDetails(req);
    if (!result) {
      return res.status(500).json({ success: false, message: 'No result returned from booking service' });
    }
    return res.status(result.statusCode || 200).json(result.data);
  } catch (error) {
    logger.error('[Booking Controller] getMyPassDetails error:', error);
    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.message || 'Server error',
      error: error.message
    });
  }
};

export const getProviderPassBookings = async (req, res) => {
  try {
    const result = await bookingService.getProviderPassBookings(req);
    if (!result) {
      return res.status(500).json({ success: false, message: 'No result returned from booking service' });
    }
    return res.status(result.statusCode || 200).json(result.data);
  } catch (error) {
    logger.error('[Booking Controller] getProviderPassBookings error:', error);
    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.message || 'Server error',
      error: error.message
    });
  }
};

export const getPassHistory = async (req, res) => {
  try {
    const result = await bookingService.getPassHistory(req);
    if (!result) {
      return res.status(500).json({ success: false, message: 'No result returned from booking service' });
    }
    return res.status(result.statusCode || 200).json(result.data);
  } catch (error) {
    logger.error('[Booking Controller] getPassHistory error:', error);
    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.message || 'Server error',
      error: error.message
    });
  }
};

export const passCheckin = async (req, res) => {
  try {
    const result = await bookingService.passCheckin(req);
    if (!result) {
      return res.status(500).json({ success: false, message: 'No result returned from booking service' });
    }
    return res.status(result.statusCode || 200).json(result.data);
  } catch (error) {
    logger.error('[Booking Controller] passCheckin error:', error);
    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.message || 'Server error',
      error: error.message
    });
  }
};

export const passCheckOut = async (req, res) => {
  try {
    const result = await bookingService.passCheckOut(req);
    if (!result) {
      return res.status(500).json({ success: false, message: 'No result returned from booking service' });
    }
    return res.status(result.statusCode || 200).json(result.data);
  } catch (error) {
    logger.error('[Booking Controller] passCheckOut error:', error);
    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.message || 'Server error',
      error: error.message
    });
  }
};

