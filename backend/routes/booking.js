/**
 * @openapi
 * tags:
 *   - name: Booking
 *     description: Parking space booking system
 *
 * /api/booking:
 *   post:
 *     tags: [Booking]
 *     security:
 *       - bearerAuth: []
 *     summary: Create a parking booking
 *
 * /api/booking/my-bookings:
 *   get:
 *     tags: [Booking]
 *     security:
 *       - bearerAuth: []
 *     summary: Get logged in user's bookings
 */


import express from 'express';
import { protect } from '../middleware/auth.js';
import { validate } from '../middleware/validation.js';
import { z } from 'zod';
import { objectIdSchema } from '../schemas/common/objectId.js';
import {
  holdSlotBodySchema,
  releaseSlotParamsSchema,
  createBookingBodySchema,
  createWalkInBodySchema,
  generateOtpParamsSchema,
  verifyOtpSchema,
  verifySecondOtpSchema,
  getSellerCheckoutReadinessParamsSchema,
  updateBookingStatusSchema,
  deleteBookingSchema,
  extendBookingSchema,
  updatePaymentStatusSchema,
  addVehicleBodySchema,
  deleteVehicleParamsSchema,
  passCheckBodySchema,
  getPassHistoryParamsSchema,
  getBookingByIdParamsSchema,
  forceCheckoutParamsSchema
} from '../schemas/booking/index.js';
import {
  createBooking,
  createSellerWalkInBooking,
  sendSellerCheckinOtp,
  sendSellerCheckoutOtp,
  getSellerCheckoutReadiness,
  getMyBookings,
  updateBookingStatus,
  getBookingById,
  deleteById,
  getProviderBookings,
  generateOTP,
  verifyOTP,
  verifySecondOtp,
  extendBooking,
  passCheckin,
  passCheckOut,
  getProviderPassBookings,
  getPassHistory,
  getMyPassDetails,
  getMyAllPasses,
  holdSlot,
  releaseSlot
} from '../controllers/booking.js';
import { getOverdueBookings, forceCheckoutBooking } from '../controllers/overdue.js';
import User from '../models/User.js';
import Booking from '../models/Booking.js';

const router = express.Router();

// Booking CRUD & listing
router.post('/hold-slot', protect, validate({ body: holdSlotBodySchema }), holdSlot);
router.delete('/hold-slot/:id', protect, validate({ params: releaseSlotParamsSchema }), releaseSlot);

// Registered before the generic '/:id' GET route further below — 'overdue'
// would otherwise be swallowed as an :id value.
router.get('/overdue', protect, getOverdueBookings);

router.post('/', protect, validate({ body: createBookingBodySchema }), createBooking);
router.post('/seller/walk-in', protect, validate({ body: createWalkInBodySchema }), createSellerWalkInBooking);
router.post('/seller/:id/otp/send', protect, validate({ params: generateOtpParamsSchema }), (req, res, next) => {
  console.log('[booking-route] legacy seller otp/send hit', {
    bookingId: req.params.id,
    userId: req.user?._id?.toString?.(),
  });
  return sendSellerCheckoutOtp(req, res, next);
});
router.post('/seller/:id/checkin-otp/send', protect, validate({ params: generateOtpParamsSchema }), sendSellerCheckinOtp);
router.post('/seller/:id/checkin-otp/verify', protect, validate(verifyOtpSchema), verifyOTP);
router.get('/seller/:id/checkout-readiness', protect, validate({ params: getSellerCheckoutReadinessParamsSchema }), getSellerCheckoutReadiness);
router.post('/seller/:id/checkout-otp/send', protect, validate({ params: generateOtpParamsSchema }), sendSellerCheckoutOtp);
router.post('/seller/:id/checkout-otp/verify', protect, validate(verifySecondOtpSchema), verifySecondOtp);
router.get('/my-bookings', protect, getMyBookings);
router.get('/provider-bookings', protect, getProviderBookings);

// OTP endpoints
router.post('/:id/generate-otp', protect, validate({ params: generateOtpParamsSchema }), generateOTP);
router.post('/:id/verify-otp', protect, validate(verifyOtpSchema), verifyOTP);
router.post('/:id/verify-second-otp', protect, validate(verifySecondOtpSchema), verifySecondOtp);

// Status route
router.put('/:id/status', protect, validate(updateBookingStatusSchema), updateBookingStatus);

// Single booking, cancel (DELETE) — frontend calls DELETE /api/booking/:bookingId with body { refundPercent }

router.delete('/:bookingId', protect, validate(deleteBookingSchema), deleteById);

// Extend route (payment flow may call this, kept for compatibility)
router.post('/:id/extend', protect, validate(extendBookingSchema), extendBooking);

// Explicit, human-confirmed "the car has actually left" action for a booking
// stuck 'overdue' — never automatic (see controllers/overdue.js for why).
router.post('/:id/force-checkout', protect, validate({ params: forceCheckoutParamsSchema }), forceCheckoutBooking);

// Payment status update (Secured & Hardened)
router.put("/:id/update-payment-status", protect, validate(updatePaymentStatusSchema), async (req, res) => {
  const { id } = req.params;
  const { paymentStatus } = req.body;

  try {
    const booking = await Booking.findById(id);
    if (!booking) {
      return res.status(404).json({ message: "Booking not found" });
    }

    const userId = req.user?._id?.toString();
    const isOwner = booking.user?.toString() === userId;
    const isHost = booking.seller?.toString() === userId || booking.provider?.toString() === userId;
    const isAdmin = ['admin', 'superadmin'].includes(req.user?.role);

    if (!isOwner && !isHost && !isAdmin) {
      return res.status(403).json({ message: "Unauthorized to update payment status for this booking" });
    }

    // Direct transition to 'paid' via raw endpoint is restricted to admins/hosts or webhook verifications
    if (paymentStatus === "paid" && !isAdmin && !isHost) {
      return res.status(400).json({ message: "Payment verification requires gateway webhook confirmation" });
    }

    booking.paymentStatus = paymentStatus;
    await booking.save();

    res.status(200).json({ message: "Payment status updated successfully", booking });
  } catch (error) {
    console.error("Error updating payment status:", error);
    res.status(500).json({ message: "Server error", error: error.message });
  }
});

// Vehicle routes kept as-is in original file (if needed)
router.post('/add-vehicle', protect, validate({ body: addVehicleBodySchema }), async (req, res) => {
  const {
    make,
    model,
    year,
    licensePlate,
    chassisNumber,
    registrationDate,
    vehicleType,
    vehicleNumber,
    plateNumber,
    regNo,
    type
  } = req.body;

  const resolvedPlate = (
    licensePlate ||
    vehicleNumber ||
    plateNumber ||
    regNo ||
    req.body.number ||
    ""
  ).toString().trim();

  if (!resolvedPlate) {
    return res.status(400).json({
      message: "Vehicle number / license plate is required."
    });
  }

  const resolvedMake = (make || "Generic").toString().trim() || "Generic";
  const resolvedModel = (model || "Vehicle").toString().trim() || "Vehicle";
  const resolvedYear = Number(year) || new Date().getFullYear();
  const resolvedType = vehicleType || type || "fourWheeler";

  try {
    const user = await User.findById(req.user.id);

    if (!user) {
      return res.status(404).json({
        message: "User not found"
      });
    }

    // normalize vehicle number
    const normalizedPlate = resolvedPlate
      .toUpperCase()
      .replace(/\s+/g, '');

    // 🚫 prevent same user adding duplicate vehicle
    const alreadyExists = user.vehicles.some(
      v =>
        v.licensePlate
          ?.trim()
          .toUpperCase()
          .replace(/\s+/g, '') === normalizedPlate
    );

    if (alreadyExists) {
      return res.status(400).json({
        message: "This vehicle already exists in your account"
      });
    }

    user.vehicles.push({
      make: resolvedMake,
      model: resolvedModel,
      year: resolvedYear,
      licensePlate: normalizedPlate,
      chassisNumber,
      registrationDate,
      vehicleType: resolvedType
    });

    await user.save();

    res.status(200).json({
      message:"Vehicle added successfully",
      vehicles:user.vehicles
    });

  } catch (error) {
    console.log(error);

    res.status(500).json({
      message:"Server error",
      error:error.message
    });
  }
});

router.get('/data/vehicles', protect, async (req, res) => {
  try {
    const user = await User.findById(req.user.id);
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }
    res.status(200).json(user.vehicles || []);
  } catch (error) {
    console.error('Error fetching vehicles:', error.message);
    res.status(500).json({ message: 'Server error.', error: error.message });
  }
});

// router.delete('/data/vehicles/:vehicleId', protect, async (req, res) => {
//   const { vehicleId } = req.params;

//   try {
//     const user = await User.findById(req.user.id);
//     if (!user) {
//       return res.status(404).json({ message: 'User not found.' });
//     }

//     const vehicleIndex = user.vehicles.findIndex(vehicle => vehicle._id.toString() === vehicleId);
//     if (vehicleIndex === -1) {
//       return res.status(404).json({ message: 'Vehicle not found.' });
//     }

//     user.vehicles.splice(vehicleIndex, 1);
//     await user.save();

//     res.status(200).json({ message: 'Vehicle deleted successfully!' });
//   } catch (error) {
//     console.log(error);
//     res.status(500).json({ message: 'Server error.', error: error.message });
//   }
// // });

router.delete('/data/vehicles/:vehicleId', protect, validate({ params: deleteVehicleParamsSchema }), async (req, res) => {
  const { vehicleId } = req.params;

  try {
    const user = await User.findById(req.user.id);

    if (!user) {
      return res.status(404).json({
        message: "User not found"
      });
    }

    const vehicle = user.vehicles.id(vehicleId);

    if (!vehicle) {
      return res.status(404).json({
        message: "Vehicle not found"
      });
    }

    // prevent delete if active booking exists
    const activeBooking = await Booking.findOne({
      user: req.user.id,
      vehicleNumber: vehicle.vehicleNumber, // or vehicle.vehicleNumber if your subdoc uses that
      status: {
        $in: ["accepted","confirmed","active","overdue"]
      }
    });

    if (activeBooking) {
      return res.status(400).json({
        message: "Cannot delete vehicle with active booking"
      });
    }

    user.vehicles.pull(vehicleId);

    await user.save();

    res.status(200).json({
      message: "Vehicle deleted successfully"
    });

  } catch (error) {
    console.log(error);

    res.status(500).json({
      message: "Server error",
      error: error.message
    });
  }
});


// for user to get pass
router.get('/get-user-pass', protect, getMyAllPasses)

// for pass detail- work for buyer
router.get('/user-pass-details/:id',protect, validate({ params: z.object({ id: objectIdSchema }) }), getMyPassDetails)

//for seller
router.get("/seller/pass-booking-data",protect,getProviderPassBookings)

// it give only history for seller
router.get('/seller/pass-history/:id',protect, validate({ params: getPassHistoryParamsSchema }), getPassHistory)
router.post('/seller/pass-check-in', protect, validate({ body: passCheckBodySchema }), passCheckin)
router.post('/seller/pass-check-out',protect, validate({ body: passCheckBodySchema }), passCheckOut)

router.get('/:id', protect, validate({ params: getBookingByIdParamsSchema }), getBookingById);

export default router;
