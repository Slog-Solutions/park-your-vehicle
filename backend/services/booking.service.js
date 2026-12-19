import { generateSecureOtp, timingSafeMatch } from '../utils/cryptoHelper.js';
import mongoose from 'mongoose';
import crypto from 'crypto';
import Booking from '../models/Booking.js';
import ParkingSpace from '../models/ParkingSpace.js';
import ParkFinderSecondUser from '../models/User.js';
import UserToken from '../models/UserToken.js';
import NotificationService from '../services/NotificationService.js';
import BookedSlot from '../models/BookedSlot.js';
import { sendNotificationToUser } from '../cronjob.js';
import axios from 'axios';
import { sendBulkSms } from '../utils/sendBulkSms.js';
import Rating from '../models/Rating.js';
import { deleteBookingChatForBooking } from './bookingChat.service.js';
import { Reservation } from '../models/Reservation.js';
import { triggerRetrainForBooking } from './parkingInsightsChat.service.js';
import { AuditLog } from '../models/AuditLog.js';
import { withLock } from '../services/lockService.js';
import { getCapacity } from '../services/inventoryService.js';
import { getAvailability, findVehicleOverlap } from '../services/availabilityService.js';
import { pickSlot, claimSlot, confirmClaim, releaseClaim, slotsEnabled, toBookingSlot } from './slot.service.js';
import { calculateBookingBreakdown } from '../services/revenue.service.js';
import { HOLD_WINDOW_MS, PAYMENT_WINDOW_MS } from '../config/timings.js';

const bookingTimers = new Map();

// getActiveSlotAvailability used to be defined here — this was one of three
// hand-duplicated copies (controllers/parking.js, routes/payment.js were the
// other two) with slightly different logic. All availability now goes
// through services/availabilityService.js, the single source of truth used
// by both the display and the capacity gates below (holdSlot, createBooking,
// createSellerWalkInBooking, extendBooking, passCheckin).

import { calculatePrice } from '../helpers/pricing.helper.js';
import { calculateCancellationBreakdown } from './revenue.service.js';
import { applyRefundToBooking } from '../helpers/applyRefund.helper.js';
import { processCashfreeRefund } from './refund.service.js';
import { logger } from '../utils/logger.js';

function createServiceRes() {
  let statusCode = 200;
  return {
    status(code) {
      statusCode = code;
      return this;
    },
    json(data) {
      return { statusCode, data };
    }
  };
}

/**
 * Normalize vehicle number: trim, uppercase, remove internal spaces.
 * Ensures consistent comparison for the vehicle-overlap validator.
 */
function normalizeVehicleNumber(vehicleNumber) {
  return String(vehicleNumber || '').trim().toUpperCase().replace(/\s+/g, '');
}

/* -------------------- controllers -------------------- */

export const holdSlot = async (req) => {
  const res = createServiceRes();
  try {
    const { parkingSpaceId, vehicleType, startTime, endTime, slotId } = req.body;

    logger.info(`[holdSlot] ▶ INCOMING body:`, JSON.stringify({ parkingSpaceId, vehicleType, startTime, endTime }));

    if (!parkingSpaceId || !vehicleType || !startTime || !endTime) {
      const missing = { parkingSpaceId: !!parkingSpaceId, vehicleType: !!vehicleType, startTime: !!startTime, endTime: !!endTime };
      logger.info(`[holdSlot] ✖ Missing fields:`, missing);
      return res.status(400).json({ message: 'Missing required fields', missing });
    }

    const parsedStart = new Date(startTime);
    const parsedEnd = new Date(endTime);

    logger.info(`[holdSlot] ▷ parsedStart=${parsedStart.toISOString()} parsedEnd=${parsedEnd.toISOString()} valid=${!isNaN(parsedStart)} endAfterStart=${parsedEnd > parsedStart}`);

    if (isNaN(parsedStart) || isNaN(parsedEnd) || parsedEnd <= parsedStart) {
      return res.status(400).json({ message: 'Invalid times', startTime, endTime });
    }

    const lockKey = `lock:parking:${parkingSpaceId}:${vehicleType}`;
    logger.info(`[holdSlot] 🔐 acquiring lock: ${lockKey}`);

    const reservation = await withLock(lockKey, 5000, async () => {
      const parking = await ParkingSpace.findById(parkingSpaceId);
      if (!parking) throw new Error("Parking space not found");

      // +60s buffer on the search window, same as before: gives a just-ending
      // adjacent booking a little breathing room rather than making a new
      // hold race it to the second.
      const bufferMs = 60 * 1000;
      const searchEnd = new Date(parsedEnd.getTime() + bufferMs);

      const avail = await getAvailability(parking, {
        vehicleType,
        start: parsedStart,
        end: searchEnd,
      });

      logger.info(`[holdSlot] 🅿 parking="${parking.title}" vehicleType=${vehicleType} capacity=${avail.capacity} occupied=${avail.occupied} reserved=${avail.reserved} available=${avail.available}`);

      if (avail.available <= 0) {
        throw new Error("No slots available for the selected time interval");
      }

      // Physical slot (only when the space has a published layout). Buyers may
      // choose in "manual" mode; otherwise the system assigns one.
      const slot = await pickSlot({
        space: parking,
        vehicleType,
        start: parsedStart,
        end: searchEnd,
        requestedSlotId: slotId,
        allowRequest: parking.slotMode === 'manual',
      });

      const expiresAt = new Date(Date.now() + HOLD_WINDOW_MS);
      const resv = await Reservation.create({
        user: req.user._id,
        parkingSpace: parkingSpaceId,
        vehicleType,
        startTime: parsedStart,
        endTime: parsedEnd,
        status: 'held_soft',
        expiresAt,
        ...(slot ? { slot: toBookingSlot(slot) } : {}),
      });

      logger.info(`[holdSlot] ✅ Reservation created: ${resv._id} expires=${resv.expiresAt.toISOString()}`);
      return resv;
    });

    if (global.io) {
      global.io.emit('slot-held', { parkingSpaceId, vehicleType });
    }

    return res.status(200).json({
      success: true,
      reservationId: reservation._id,
      expiresAt: reservation.expiresAt,
      slot: reservation.slot?.slotId ? reservation.slot : null,
    });
  } catch (err) {
    if (err.status && typeof err.code === 'string' && err.code.startsWith('SLOT_')) {
      return res.status(err.status).json({ success: false, message: err.message, code: err.code });
    }
    if (err.message === "No slots available for the selected time interval" || err.message === "Parking space not found") {
      logger.info(`[holdSlot] ✖ 400:`, err.message);
      return res.status(400).json({ success: false, message: err.message });
    }
    if (err.message && err.message.includes("Server busy")) {
      logger.info(`[holdSlot] ✖ 409: Server busy (Lock timeout)`);
      return res.status(409).json({ success: false, message: 'Server busy, please try again' });
    }
    logger.error('[holdSlot] 💥 unexpected error:', err);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
};

export const releaseSlot = async (req) => {
  const res = createServiceRes();
  try {
    const { id } = req.params;
    
    const reservation = await Reservation.findOneAndUpdate(
      { _id: id, user: req.user._id, status: { $in: ['held_soft', 'held_hard'] } },
      { status: 'released' },
      { new: true }
    );

    if (reservation && global.io) {
      global.io.emit('slot-released', { 
        parkingSpaceId: reservation.parkingSpace, 
        vehicleType: reservation.vehicleType 
      });
    }

    return res.status(200).json({ success: true });
  } catch (err) {
    logger.error('[releaseSlot] error', err);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
};

export const createBooking = async (req) => {
  const res = createServiceRes();
  const session = await mongoose.startSession();
  session.startTransaction();
  let slotClaim = null;
  try {
    const {
      parkingSpaceId,
      startTime,
      endTime,
      vehicleNumber,
      vehicleType,
      vehicleModel,
      contactNumber,
      chassisNumber,
      durationType, // "hourly" | "day" | "pass"
      passType,     // "weekly" | "monthly"
      reservationId // hold produced by holdSlot; consumed atomically below
    } = req.body;

    if (!parkingSpaceId) return res.status(400).json({ message: 'parkingSpaceId required' });

    const resolvedContactNumber = String(contactNumber || req.user?.phone || '').trim();
    if (!resolvedContactNumber) {
      return res.status(400).json({ message: 'contactNumber is required' });
    }

    const parkingSpace = await ParkingSpace.findById(parkingSpaceId);
    if (!parkingSpace) return res.status(404).json({ message: 'Parking space not found' });

    // Use the price field your project expects:
    const pricePerHour = parkingSpace.priceParking ?? parkingSpace.pricePerHour;
    if (!startTime || !endTime) {
      return res.status(400).json({ message: 'Invalid data: startTime, endTime and price required' });
    }

    const parsedStart = new Date(startTime);
    const parsedEnd = new Date(endTime);
    if (isNaN(parsedStart) || isNaN(parsedEnd)) {
      return res.status(400).json({ message: 'Invalid times' });
    }
    if (parsedEnd.getTime() <= parsedStart.getTime()) {
      return res.status(400).json({ message: 'endTime must be after startTime' });
    }

    // ── Idempotent slot allocation ───────────────────────────────────────────
    // The buyer flow first holds a slot (holdSlot -> Reservation) and passes the
    // reservationId here. We atomically flip that hold held -> confirmed so a
    // double-submit / retry can NEVER create more than one booking, and the
    // user's own pending bookings are not re-counted as overlaps. When there is
    // no reservationId (non-buyer / legacy callers) we fall back to a locked
    // capacity check.
    let consumedReservation = null;
    if (reservationId) {
      const now = new Date();
      consumedReservation = await Reservation.findOneAndUpdate(
        {
          _id: reservationId,
          user: req.user._id,
          status: { $in: ['held_soft', 'held_hard'] },
          expiresAt: { $gt: now },
        },
        { status: 'confirmed' },
        { new: true, session }
      );

      if (!consumedReservation) {
        // The hold could not be claimed. Distinguish duplicate submit vs expiry.
        const existing = await Reservation.findOne({ _id: reservationId, user: req.user._id });
        if (existing?.bookingId) {
          const existingBooking = await Booking.findById(existing.bookingId);
          if (existingBooking) {
            // Duplicate submit for the same hold — return the original booking.
            return res.status(200).json({
              message: 'Booking already created',
              booking: existingBooking,
              referenceId: existingBooking._id,
            });
          }
        }
        if (existing && existing.status === 'confirmed') {
          return res.status(409).json({ message: 'Booking is already being processed. Please wait a moment.' });
        }
        return res.status(400).json({ message: 'Your slot hold has expired. Please reserve the slot again.' });
      }
    } else {
      // Fallback: no prior hold — validate capacity under a lock.
      const lockKey = `lock:parking:${parkingSpace._id}:${vehicleType}`;
      await withLock(lockKey, 5000, async () => {
        const bufferMs = 60 * 1000;
        const searchEnd = new Date(parsedEnd.getTime() + bufferMs);

        const avail = await getAvailability(parkingSpace, {
          vehicleType,
          start: parsedStart,
          end: searchEnd,
        });

        // getAvailability's occupied count includes every user's held
        // reservations, but a caller reaching this legacy no-reservationId
        // path shouldn't be blocked by a *different* hold of their own — add
        // back whatever share of the count belongs to this user.
        const ownHeldCount = await Reservation.countDocuments({
          parkingSpace: parkingSpace._id,
          ...(vehicleType ? { vehicleType } : {}),
          startTime: { $lt: searchEnd },
          endTime: { $gt: parsedStart },
          status: { $in: ['held_soft', 'held_hard'] },
          expiresAt: { $gt: new Date() },
          user: req.user._id,
        });

        if (avail.available + ownHeldCount <= 0) {
          throw new Error('No slots available for the selected time interval');
        }
      });
    }

    // ── Physical slot ────────────────────────────────────────────────────────
    // A hold already carries its slot. Otherwise (legacy hold / no hold) claim
    // one now under the slot lock so nobody else can take it before we save.
    let bookingSlot = consumedReservation?.slot?.slotId ? consumedReservation.slot : null;
    if (!bookingSlot && slotsEnabled(parkingSpace)) {
      const claimed = await claimSlot({
        space: parkingSpace,
        vehicleType,
        start: parsedStart,
        end: parsedEnd,
        requestedSlotId: req.body.slotId,
        allowRequest: parkingSpace.slotMode === 'manual',
        userId: req.user._id,
      });
      slotClaim = claimed.claim;
      bookingSlot = claimed.slot ? toBookingSlot(claimed.slot) : null;
    }

// Resolve active pricing (base or pricingOverride)
const basePricing = parkingSpace.pricing || {};
let activePricing = { ...basePricing };
const bookingOverrides = parkingSpace.pricingOverrides || [];
const bookingStartDay = parsedStart.getDay();
for (const override of bookingOverrides) {
  let matched = false;
  if (override.type === 'day_of_week' && override.daysOfWeek?.includes(bookingStartDay)) matched = true;
  if (override.type === 'date_range' && override.startDateTime && override.endDateTime) {
    const from = new Date(override.startDateTime);
    const to = new Date(override.endDateTime);
    if (parsedStart >= from && parsedStart <= to) matched = true;
  }
  if (matched && override.pricing) {
    activePricing = {
      hourly: override.pricing.hourly ?? basePricing.hourly,
      day:    override.pricing.day    ?? basePricing.day,
      pass:   override.pricing.pass   ?? basePricing.pass,
    };
    break;
  }
}

// =====================
// VALIDATE BASED ON durationType
// =====================

if (durationType === "hourly") {
  const vtPricing = activePricing?.hourly?.[vehicleType];
  const slabs = vtPricing?.slabs;
  const rate = vtPricing?.rate;

  if ((!slabs || slabs.length === 0) && (!rate || rate <= 0)) {
    return res.status(400).json({
      message: `Hourly pricing not available for ${vehicleType}`
    });
  }
}

if (durationType === "day") {
  const price = activePricing?.day?.[vehicleType] ?? (typeof activePricing?.day?.rate === 'number' ? activePricing.day.rate : undefined);

  if (!price) {
    return res.status(400).json({
      message: `Day pricing not available for ${vehicleType}`
    });
  }
}

if (durationType === "pass") {
  const price = activePricing?.pass?.[passType]?.[vehicleType];

  if (!price) {
    return res.status(400).json({
      message: `Pass pricing not available for ${vehicleType}`
    });
  }
}

    // ── Persist the complete price breakdown at booking creation ────────────────────
    // Use the same calculateBookingBreakdown() that preview-fee uses, so the persisted
    // booking is guaranteed to match what the customer was quoted. Mark chargesApplied: true
    // immediately — it's only a "cache flag," not a "payment settled" flag; actual settlement
    // flows (cash/webhook/verify-payment) all call recalculateBookingCharges directly.
    const breakdown = await calculateBookingBreakdown({
      parkingSpaceId,
      vendorId: parkingSpace.owner || null,
      vehicleType,
      durationType,
      startTime: parsedStart,
      endTime: parsedEnd,
      passType,
      coupon: null,
      isOverdue: false,
      parkingSpace,
    });

    // ── Vehicle overlap validation ───────────────────────────────────────────
    // Enforce: one vehicle number can only have one active/overlapping booking
    // at a time (across any parking space). Use a per-vehicle lock to prevent
    // race conditions.
    const normalizedVehicleNumber = normalizeVehicleNumber(vehicleNumber);
    if (normalizedVehicleNumber) {
      const vehicleLockKey = `lock:vehicle:${normalizedVehicleNumber}`;
      await withLock(vehicleLockKey, 5000, async () => {
        const conflict = await findVehicleOverlap(normalizedVehicleNumber, {
          start: parsedStart,
          end: parsedEnd,
        });
        if (conflict) {
          const err = new Error(
            `This vehicle (${normalizedVehicleNumber}) already has an active booking during the selected time. Please choose a different time slot or vehicle.`
          );
          err.statusCode = 409;
          throw err;
        }
      });
    }

    // Create booking
    const booking = new Booking({
      user: req.user._id,
      parkingSpace: parkingSpaceId,
      startTime: parsedStart,
      endTime: parsedEnd,
  // 🔥 PRICE BREAKDOWN — persisted from breakdown, matching what preview-fee quoted
  basePrice: breakdown.baseRate,
  discountPercent: breakdown.discountPercent || 0,
  discountAmount: breakdown.discountAmount,
  priceAfterDiscount: breakdown.parkingRevenue,
  convenienceFee: breakdown.convenienceFee,
  handlingFee: breakdown.handlingFee,
  totalPrice: breakdown.customerPaid,
  financialBreakdown: breakdown,

  // 🔥 FLAG — set to true immediately (cache flag, not "payment settled" flag)
  chargesApplied: true,
      pricePerHour: parkingSpace.pricePerHour,
      pricePerHour,
      vehicleNumber: normalizedVehicleNumber,
      vehicleType,
      durationType,
      vehicleModel,
      contactNumber: resolvedContactNumber,
      chassisNumber,
      providerId: parkingSpace.owner,
      status: 'accepted',
      paymentStatus: 'pending',
      bookingType:"buyer",
      overdueFinePaid: false,
      checkinReminderSent: false,
    checkoutReminderSent: false,
    sessionEndAt: parsedEnd,
    });



    
if (durationType === "pass") {
  booking.isPass = true;
  booking.passType = passType;

  // 🔥 generate pass code
  booking.passCode = Math.random().toString(36).substring(2, 9).toUpperCase();

  booking.passStart = parsedStart;

  const days = passType === "weekly" ? 7 : 30;

  booking.passEnd = new Date(
    parsedStart.getTime() + days * 24 * 60 * 60 * 1000
  );
}

    if (bookingSlot) booking.slot = bookingSlot;
    try {
      await booking.save({ session });
      await confirmClaim(slotClaim, booking._id);
    } catch (saveErr) {
      // Booking failed to persist — release the hold so the user can retry.
      if (consumedReservation) {
        await Reservation.findByIdAndUpdate(consumedReservation._id, {
          status: 'held_soft',
          expiresAt: new Date(Date.now() + HOLD_WINDOW_MS),
        }, { session }).catch(() => {});
      }
      throw saveErr;
    }

    // Link the consumed hold to the booking so any duplicate submit for the
    if (consumedReservation) {
      await Reservation.findByIdAndUpdate(consumedReservation._id, { bookingId: booking._id }, { session }).catch(() => {});
    }

    // Audit
    try {
      const bs = new BookedSlot({
        user: req.user._id,
        parkingSpace: parkingSpaceId,
        booking: booking._id,
        startTime: parsedStart,
        endTime: parsedEnd,
      });
      await bs.save({ session });
    } catch (errBs) {
      logger.warn('[createBooking] failed to create BookedSlot', errBs);
    }

    // ✅ Commit transaction immediately so database locks are released in milliseconds
    await session.commitTransaction();
    session.endSession();

    const availableVehicleTypes = [];

    if (activePricing.hourly?.twoWheeler?.slabs?.length > 0 ||
        activePricing.day?.twoWheeler ||
        activePricing.pass?.weekly?.twoWheeler) {
      availableVehicleTypes.push("twoWheeler");
    }

    if (activePricing.hourly?.fourWheeler?.slabs?.length > 0 ||
        activePricing.day?.fourWheeler ||
        activePricing.pass?.weekly?.fourWheeler) {
      availableVehicleTypes.push("fourWheeler");
    }

    if (activePricing.hourly?.heavyWheeler?.slabs?.length > 0 ||
        activePricing.day?.heavyWheeler ||
        activePricing.pass?.weekly?.heavyWheeler) {
      availableVehicleTypes.push("heavyWheeler");
    }

    parkingSpace.availableVehicleTypes = availableVehicleTypes;

    // ⚡ Asynchronous non-blocking push notification (never blocks client response)
    setImmediate(() => {
      sendNotificationToUser(
        booking,
        "Booking Created",
        "Your parking is booked. Pay now to avoid cancellation."
      ).catch((notifErr) => {
        logger.error('[createBooking] Background notification error:', notifErr?.message || notifErr);
      });
    });

    // 🤖 Always trigger incremental ML retrain on new booking (even if Socket.IO isn't attached)
    setImmediate(() => {
      triggerRetrainForBooking(booking, parkingSpace).catch(() => {});
    });

    // ⚡ Asynchronous socket emits after transaction has committed
    if (global.io) {
      setImmediate(async () => {
        try {
          const populated = await Booking.findById(booking._id)
            .populate('parkingSpace')
            .populate('user', 'name email');
          if (populated) {
            global.io.emit('booking-created', { booking: populated });
            if (booking.providerId) {
              global.io.to(`provider-${booking.providerId}`).emit("provider-bookings", {
                booking: populated,
                type: "created"
              });
            }
          }
        } catch (emitErr) {
          logger.warn('[createBooking] emit error', emitErr);
        }
      });
    }

    if (booking.isPass) {
      return res.status(201).json({
        message: "Pass booking created",
        passCode: booking.passCode,
        validTill: booking.passEnd,
        booking,
        availableVehicleTypes
      });
    }

    return res.status(201).json({ message: 'Booking created and auto-accepted; proceed to payment', booking, availableVehicleTypes });
  } catch (error) {
    await session.abortTransaction();
    session.endSession();
    await releaseClaim(slotClaim);

    if (error.status && typeof error.code === 'string' && error.code.startsWith('SLOT_')) {
      return res.status(error.status).json({ message: error.message, code: error.code });
    }
    if (error.message === 'No slots available for the selected time interval') {
      return res.status(400).json({ message: error.message });
    }
    if (error.message && error.message.includes('Server busy')) {
      logger.info(`[createBooking] ✖ 409: Server busy (Lock timeout)`);
      return res.status(409).json({ message: 'Server busy, please try again' });
    }
    logger.error('createBooking error', error);
    return res.status(500).json({ message: 'Failed to create booking', error: error.message });
  }
};

const buildWalkInEmail = (mobileNumber = '') => {
  const digits = String(mobileNumber || '').replace(/\D/g, '');
  const suffix = `${Date.now()}${Math.floor(Math.random() * 1000)}`;
  const localPart = digits ? `walkin-${digits}-${suffix}` : `walkin-${suffix}`;
  return `${localPart}@walkin.local`;
};

const normalizePhoneNumber = (value = '') => {
  const raw = String(value || '').trim();
  if (!raw) return '';
  if (raw.startsWith('+')) return raw;
  const digits = raw.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length === 10) return `+91${digits}`;
  return `+${digits}`;
};

const sendBookingOtpSms = async ({ to, otp }) => {
  const phone = normalizePhoneNumber(to);

  if (!phone) {
    throw new Error("Invalid phone number");
  }

  return await sendBulkSms(phone, otp);
};

const resolveBookingOtpPhone = async (booking) => {
  if (booking.contactNumber) return booking.contactNumber;
  const userId = booking.user?._id || booking.user;
  if (!userId) return '';
  const customer = await ParkFinderSecondUser.findById(userId).select('phone');
  return customer?.phone || '';
};

const isProviderAuthorizedForBooking = (booking, providerId) => {
  if (!booking || !providerId) return false;
  if (booking.providerId) {
    return booking.providerId.toString() === providerId.toString();
  }
  if (booking.parkingSpace && booking.parkingSpace.owner) {
    const ownerId = booking.parkingSpace.owner._id || booking.parkingSpace.owner;
    return ownerId && ownerId.toString() === providerId.toString();
  }
  return false;
};

const ensureWalkInCustomer = async ({ customerName, mobileNumber }, session) => {
  const normalizedMobile = String(mobileNumber || '').trim();

  if (normalizedMobile) {
    const byPhone = await ParkFinderSecondUser.findOne({ phone: normalizedMobile }, null, { session });
    if (byPhone) return byPhone;
  }

  const randomPassword = crypto.randomBytes(18).toString('base64url');
  const user = await ParkFinderSecondUser.create([{
    name: customerName || 'Walk-in Customer',
    email: buildWalkInEmail(normalizedMobile).toLowerCase(),
    password: randomPassword,
    phone: normalizedMobile || null,
    isVerified: true,
  }], { session });
  return user[0];
};

export const createSellerWalkInBooking = async (req) => {
  const res = createServiceRes();
  const session = await mongoose.startSession();
  session.startTransaction();
  let slotClaim = null;
  try {
    const {
      parkingSpaceId,
      customerName,
      mobileNumber,
      startTime,
      endTime,
      paymentMode = 'pay_in',
      vehicleNumber,
      vehicleType,
      durationType,
      passType,
      vehicleModel,
      chassisNumber,
      autoGenerateOtp = false,
    } = req.body;

    const isPayOut = paymentMode === 'pay_out';
    const requiresEndTime = !isPayOut;
    if (!parkingSpaceId || !mobileNumber || (!isPayOut && !startTime) || !vehicleType || !durationType || (requiresEndTime && !endTime)) {
      return res.status(400).json({
        message: requiresEndTime
          ? 'parkingSpaceId, mobileNumber, startTime, vehicleType, durationType and endTime are required'
          : 'parkingSpaceId, mobileNumber, vehicleType and durationType are required for pay_out walk-in bookings',
      });
    }

    // ❌ block pass booking in walk-in
if (durationType === "pass") {
  return res.status(400).json({
    message: "Pass booking is not allowed in walk-in"
  });
}

    const parkingSpace = await ParkingSpace.findById(parkingSpaceId);
    if (!parkingSpace) return res.status(404).json({ message: 'Parking space not found' });

    if (!parkingSpace.owner || parkingSpace.owner.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'Not authorized to create walk-in booking for this parking space' });
    }

    // const pricePerHour = parkingSpace.priceParking ?? parkingSpace.pricePerHour;
//     const pricePerHour = Number(
//   parkingSpace.pricePerHour ?? parkingSpace.priceParking
// );
//     if (!pricePerHour) {
//       return res.status(400).json({ message: 'Parking price is not configured for this space' });
//     }

    const parsedStart = isPayOut ? new Date() : new Date(startTime);
    const parsedEnd = isPayOut ? null : new Date(endTime);

    if (isNaN(parsedStart) || (!isPayOut && isNaN(parsedEnd))) {
      return res.status(400).json({ message: isPayOut ? 'Invalid current time' : 'Invalid startTime or endTime' });
    }
    if (!isPayOut && parsedEnd.getTime() <= parsedStart.getTime()) {
      return res.status(400).json({ message: 'endTime must be after startTime' });
    }

    // Walk-ins are meant to be able to consume the walk-in reserve, so this
    // uses availableForWalkIn (no reserve subtracted) — same reasoning as the
    // pay-out socket emit above. pay_out has no fixed window (open-ended, pay
    // on exit) so it checks "right now" (the service's default); pay_in has
    // an explicit start/end.
    const walkInAvail = await getAvailability(parkingSpace, {
      vehicleType,
      start: isPayOut ? undefined : parsedStart,
      end: isPayOut ? undefined : parsedEnd,
    });

    const physicalFree = walkInAvail ? (walkInAvail.capacity - walkInAvail.occupied) : 0;
    if (!walkInAvail || (walkInAvail.availableForWalkIn <= 0 && physicalFree <= 0)) {
      return res.status(400).json({ message: 'No slots available for the selected time interval' });
    }

    // Physical slot: the seller/operator may pick one (any mode); else auto.
    let walkInSlot = null;
    if (slotsEnabled(parkingSpace)) {
      const claimed = await claimSlot({
        space: parkingSpace,
        vehicleType,
        start: parsedStart,
        end: isPayOut ? new Date(parsedStart.getTime() + 12 * 60 * 60 * 1000) : parsedEnd,
        requestedSlotId: req.body.slotId,
        allowRequest: true,
        userId: req.user._id,
      });
      slotClaim = claimed.claim;
      walkInSlot = claimed.slot ? toBookingSlot(claimed.slot) : null;
    }

    const customer = await ensureWalkInCustomer({ customerName, mobileNumber }, session);


    const pricing = parkingSpace.pricing || {};

// ✅ HOURLY
if (durationType === "hourly") {
  const slabs = pricing?.hourly?.[vehicleType]?.slabs;

  if (!slabs || slabs.length === 0) {
    return res.status(400).json({
      message: `Hourly pricing not available for ${vehicleType}`
    });
  }
}

// ✅ DAY
if (durationType === "day") {
  const price = pricing?.day?.[vehicleType];

  if (!price) {
    return res.status(400).json({
      message: `Day pricing not available for ${vehicleType}`
    });
  }
}

// ── Pricing: for pay-out (open-ended) walk-ins, defer until checkout; for others, compute now ──
let breakdown = null;
if (!isPayOut) {
  breakdown = await calculateBookingBreakdown({
    parkingSpaceId: parkingSpace._id,
    vendorId: parkingSpace.owner || null,
    vehicleType,
    durationType,
    startTime: parsedStart,
    endTime: parsedEnd,
    passType: null,
    coupon: null,
    isOverdue: false,
  });
}

    // ── Vehicle overlap validation ───────────────────────────────────────────
    // Enforce: one vehicle number can only have one active/overlapping booking
    // at a time (across any parking space). Use a per-vehicle lock to prevent
    // race conditions. Skip for pay_out (open-ended, no fixed window).
    const normalizedVehicleNumber = normalizeVehicleNumber(vehicleNumber);
    if (normalizedVehicleNumber && !isPayOut) {
      const vehicleLockKey = `lock:vehicle:${normalizedVehicleNumber}`;
      await withLock(vehicleLockKey, 5000, async () => {
        const conflict = await findVehicleOverlap(normalizedVehicleNumber, {
          start: parsedStart,
          end: parsedEnd,
        });
        if (conflict) {
          const err = new Error(
            `This vehicle (${normalizedVehicleNumber}) already has an active booking during the selected time. Please choose a different time slot or vehicle.`
          );
          err.statusCode = 409;
          throw err;
        }
      });
    }

    const booking = new Booking({
      user: customer._id,
      parkingSpace: parkingSpace._id,
      startTime: parsedStart,
      endTime: isPayOut ? null : parsedEnd,
      // Price breakdown: only persist for non-payOut walk-ins; payOut will be priced at checkout
      ...(breakdown ? {
        basePrice: breakdown.baseRate,
        discountPercent: breakdown.discountPercent || 0,
        discountAmount: breakdown.discountAmount,
        priceAfterDiscount: breakdown.parkingRevenue,
        convenienceFee: breakdown.convenienceFee,
        handlingFee: breakdown.handlingFee,
        totalPrice: breakdown.customerPaid,
        financialBreakdown: breakdown,
        chargesApplied: true,
      } : {
        basePrice: 0,
        discountPercent: 0,
        discountAmount: 0,
        priceAfterDiscount: 0,
        totalPrice: 0,
        chargesApplied: false,
      }),
      // pricePerHour,
      vehicleNumber: normalizedVehicleNumber,
      customerName: String(customerName || 'Walk-in Customer').trim(),
      vehicleType,
      vehicleModel,
      contactNumber: String(mobileNumber).trim(),
      chassisNumber,
      providerId: parkingSpace.owner,
      status: isPayOut ? 'active' : 'pending',
      paymentStatus: 'pending',
      paymentMode,
      durationType,
      bookingType: 'walkin',
      overdueFinePaid: false,
      startedAt: isPayOut ? parsedStart : null,
      sessionEndAt: isPayOut ? null : parsedEnd,
    });

    let generatedOtp = null;
    let smsDelivery = null;
    const normalizedMobile = normalizePhoneNumber(String(mobileNumber).trim());
    if (autoGenerateOtp && booking.paymentStatus === 'paid') {
      generatedOtp = generateSecureOtp(6);
      booking.otp = generatedOtp;
      booking.otpProvider = 'local';
      booking.otpPhone = normalizedMobile || null;
      booking.otpExpires = new Date(Date.now() + 10 * 60 * 1000);
      booking.otpVerified = false;
    }

    if (walkInSlot) booking.slot = walkInSlot;
    await booking.save({ session });
    await confirmClaim(slotClaim, booking._id);

    if (generatedOtp) {
      try {
        smsDelivery = await sendBookingOtpSms({
          to: String(mobileNumber).trim(),
          otp: generatedOtp,
          bookingId: booking._id,
          purpose: 'check-in',
        });
        // if (smsDelivery?.channel === 'verify') {
        //   booking.otp = null;
        //   booking.otpProvider = 'twilio_verify';
        //   booking.otpPhone = normalizedMobile || null;
        //   await booking.save();
        // }
      } catch (smsErr) {
        smsDelivery = { status: 'failed', error: smsErr.message };
        logger.warn('[createSellerWalkInBooking] OTP SMS failed', smsErr.message);
      }
    }

    try {
      if (!isPayOut) {
        const bs = new BookedSlot({
          user: customer._id,
          parkingSpace: parkingSpace._id,
          booking: booking._id,
          startTime: parsedStart,
          endTime: parsedEnd,
        });
        await bs.save({ session });
      }
    } catch (errBs) {
      logger.warn('[createSellerWalkInBooking] failed to create BookedSlot', errBs);
    }

    // ✅ Commit transaction before emitting events
    await session.commitTransaction();
    session.endSession();

    setImmediate(() => {
      triggerRetrainForBooking(booking, parkingSpace).catch(() => {});
    });

    try {
      if (global.io) {
        const populated = await Booking.findById(booking._id).populate('parkingSpace').populate('user', 'name email');
        global.io.emit('booking-created', { booking: populated });
        if (isPayOut) {
          const avail = await getAvailability(parkingSpace, { vehicleType });
          global.io.emit('parking-updated', {
            parkingId: parkingSpace._id.toString(),
            availableSpots: avail ? avail.availableForWalkIn : 0,
          });
        }

          if (booking.providerId) {
    global.io.to(`provider-${booking.providerId}`).emit("provider-bookings", {
      booking: populated,
      type: "created"
    });
  }
      }
    } catch (emitErr) {
      logger.warn('[createSellerWalkInBooking] emit error', emitErr);
    }

    const populated = await Booking.findById(booking._id).populate('parkingSpace').populate('user', 'name email phone');

    return res.status(201).json({
      message: 'Walk-in booking created successfully',
      booking: populated,
      basePrice: booking.basePrice,
      discountPercent: booking.discountPercent,
      discountAmount: booking.discountAmount,
      priceAfterDiscount: booking.priceAfterDiscount,
      totalPrice: booking.totalPrice,
      paymentRequired: true,
      nextStep: paymentMode === 'pay_out'
        ? 'Collect payment at checkout to complete the walk-in session'
        : 'Complete payment to auto-start session',
      checkinOtp: generatedOtp && smsDelivery?.channel !== 'verify'
        ? {
            otp: generatedOtp,
            expiresAt: booking.otpExpires,
            delivery: 'response',
          }
        : null,
      smsDelivery,
    });
  } catch (error) {
    await session.abortTransaction();
    session.endSession();
    await releaseClaim(slotClaim);
    if (error.status && typeof error.code === 'string' && error.code.startsWith('SLOT_')) {
      return res.status(error.status).json({ message: error.message, code: error.code });
    }
    logger.error('createSellerWalkInBooking error', error);
    return res.status(500).json({ message: 'Failed to create walk-in booking', error: error.message });
  }
};

export const sendSellerCheckinOtp = async (req) => {
  const res = createServiceRes();
  try {
    const bookingId = req.params.id;
    const providerId = req.user._id;

    const booking = await Booking.findById(bookingId).populate({
      path: 'parkingSpace',
      populate: { path: 'owner', select: '_id' },
    });
    if (!booking) return res.status(404).json({ message: 'Booking not found' });

    if (!isProviderAuthorizedForBooking(booking, providerId)) {
      return res.status(403).json({ message: 'Not authorized' });
    }

    if (booking.paymentStatus !== 'paid') {
      return res.status(400).json({ message: 'Payment pending. Complete payment before sending check-in OTP.' });
    }

    if (!['accepted', 'confirmed'].includes(booking.status)) {
      return res.status(400).json({ message: 'Check-in OTP can be sent only for accepted/confirmed booking' });
    }

let otp = booking.otp;

// ✅ If already generated → reuse
if (!otp) {
  otp = generateSecureOtp(6);

  booking.otp = otp;
  booking.otpProvider = 'local';
  booking.otpExpires = null; // no expiry
  booking.otpVerified = false;

  await booking.save();
}

    let targetPhone = booking.contactNumber || '';
    if (!targetPhone && booking.user) {
      const customer = await ParkFinderSecondUser.findById(booking.user).select('phone');
      targetPhone = customer?.phone || '';
    }
    booking.otpPhone = normalizePhoneNumber(targetPhone) || null;
    await booking.save();

    const smsDelivery = await sendBookingOtpSms({
      to: targetPhone,
      otp,
      bookingId: booking._id,
      purpose: 'check-in',
    });
    // if (smsDelivery?.channel === 'verify') {
    //   booking.otp = null;
    //   booking.otpProvider = 'twilio_verify';
    //   await booking.save();
    // }

    try {
      if (global.io) {
        const populated = await Booking.findById(booking._id).populate('parkingSpace').populate('user', 'name email phone');
        global.io.emit('booking-updated', { booking: populated });
      }
    } catch (emitErr) {
      logger.warn('[sendSellerCheckinOtp] emit error', emitErr);
    }

    return res.status(200).json({
      message: 'Check-in OTP sent to customer mobile',
      bookingId: booking._id,
      otpExpires: booking.otpExpires,
      smsDelivery,
    });
  } catch (err) {
    logger.error('sendSellerCheckinOtp error', err);
    return res.status(500).json({ message: 'Failed to send check-in OTP', error: err.message });
  }
};

export const sendSellerCheckoutOtp = async (req) => {
  const res = createServiceRes();
  try {
    const bookingId = req.params.id;
    const providerId = req.user._id;

    const booking = await Booking.findById(bookingId).populate({
      path: 'parkingSpace',
      populate: { path: 'owner', select: '_id' },
    });
    if (!booking) return res.status(404).json({ message: 'Booking not found' });

    if (!isProviderAuthorizedForBooking(booking, providerId)) {
      return res.status(403).json({ message: 'Not authorized' });
    }

    if (booking.paymentStatus !== 'paid') {
      return res.status(400).json({ message: 'Checkout OTP can be generated only for paid bookings' });
    }
    if (!['active', 'overdue'].includes(booking.status)) {
      return res.status(400).json({ message: 'Checkout OTP can be sent only for active/overdue booking' });
    }
    if (booking.status === 'overdue' && !booking.overdueFinePaid) {
      return res.status(400).json({
        message: 'Overdue payment pending. Complete overdue payment first, then send checkout OTP.',
        paymentRequired: true,
        fineRequired: true,
      });
    }

let otp = booking.secondOtp;

// ✅ reuse if exists
if (!otp) {
  otp = generateSecureOtp(6);
  booking.secondOtp = otp;
  booking.secondOtpProvider = 'local';
  booking.secondOtpExpires = null;
  await booking.save();
}
    let targetPhone = booking.contactNumber || '';
    if (!targetPhone && booking.user) {
      const customer = await ParkFinderSecondUser.findById(booking.user).select('phone');
      targetPhone = customer?.phone || '';
    }
    booking.secondOtpPhone = normalizePhoneNumber(targetPhone) || null;
    await booking.save();

    const smsDelivery = await sendBookingOtpSms({
      to: targetPhone,
      otp,
      bookingId: booking._id,
      purpose: 'checkout',
    });
    // if (smsDelivery?.channel === 'verify') {
    //   booking.secondOtp = null;
    //   booking.secondOtpProvider = 'twilio_verify';
    //   await booking.save();
    // }

    try {
      if (global.io) {
        const populated = await Booking.findById(booking._id).populate('parkingSpace').populate('user', 'name email phone');
        global.io.emit('booking-updated', { booking: populated });
      }
    } catch (emitErr) {
      logger.warn('[sendSellerCheckoutOtp] emit error', emitErr);
    }

    return res.status(200).json({
      message: 'Checkout OTP sent to customer mobile',
      bookingId: booking._id,
      otpExpires: booking.secondOtpExpires,
      smsDelivery,
    });
  } catch (err) {
    logger.error('sendSellerCheckoutOtp error', err);
    return res.status(500).json({ message: 'Failed to send checkout OTP', error: err.message });
  }
};

export const getSellerCheckoutReadiness = async (req) => {
  const res = createServiceRes();
  try {
    const bookingId = req.params.id;
    const providerId = req.user._id;

    const booking = await Booking.findById(bookingId).populate({
      path: 'parkingSpace',
      populate: { path: 'owner', select: '_id' },
    });
    if (!booking) return res.status(404).json({ message: 'Booking not found' });

    if (!isProviderAuthorizedForBooking(booking, providerId)) {
      return res.status(403).json({ message: 'Not authorized' });
    }

    if (!['active', 'overdue'].includes(booking.status)) {
      return res.status(200).json({
        canSendCheckoutOtp: false,
        paymentRequired: false,
        fineRequired: false,
        reason: `Checkout not allowed in status '${booking.status}'`,
      });
    }

    if (booking.paymentStatus !== 'paid') {
      return res.status(200).json({
        canSendCheckoutOtp: false,
        paymentRequired: true,
        fineRequired: false,
        reason: 'Primary payment pending',
      });
    }

    if (booking.status === 'overdue' && !booking.overdueFinePaid) {
      return res.status(200).json({
        canSendCheckoutOtp: false,
        paymentRequired: true,
        fineRequired: true,
        reason: 'Overdue payment pending',
      });
    }

    return res.status(200).json({
      canSendCheckoutOtp: true,
      paymentRequired: false,
      fineRequired: false,
      reason: null,
    });
  } catch (err) {
    logger.error('getSellerCheckoutReadiness error', err);
    return res.status(500).json({ message: 'Failed to check checkout readiness', error: err.message });
  }
};

// Every value Booking.status's schema enum accepts (models/Booking.js).
// Used to validate the `status` filter below so a typo silently returns
// zero rows instead of a clear 400.
const VALID_BOOKING_STATUSES = ['pending', 'accepted', 'rejected', 'confirmed', 'active', 'overdue', 'completed', 'cancelled'];

const toFiniteNumber = (val) => {
  const num = Number(val);
  return Number.isFinite(num) ? num : 0;
};

const MY_BOOKINGS_SELECT =
  '_id user parkingSpace startTime endTime status paymentStatus ' +
  'vehicleNumber vehicleType vehicleModel contactNumber durationType ' +
  'basePrice totalPrice convenienceFee handlingFee ' +
  'discountAmount priceAfterDiscount ' +
  'financialBreakdown chargesApplied ' +
  'customeName customerName bookingType paymentMode ' +
  'buyerRatedSeller sellerRatedBuyer finePaid ' +
  'refund invoiceNumber invoiceUrl ' +
  // Check-in (otp) and check-out (secondOtp) codes — scoped to req.user._id
  'otp otpExpires otpVerified secondOtp secondOtpExpires ' +
  'createdAt cancelledAt';

const fetchMyBookingsSafe = async (query, skip, limit) => {
  try {
    return await Booking.find(query)
      .select(MY_BOOKINGS_SELECT)
      .populate('parkingSpace', '_id title location address city owner')
      .sort('-createdAt')
      .skip(skip)
      .limit(limit)
      .lean();
  } catch (popErr) {
    logger.warn('[getMyBookings] populate failed, falling back to safe manual space lookup:', popErr?.message);
    const rawBookings = await Booking.find(query)
      .select(MY_BOOKINGS_SELECT)
      .sort('-createdAt')
      .skip(skip)
      .limit(limit)
      .lean();

    const validSpaceIds = [
      ...new Set(
        rawBookings
          .map((b) => (b?.parkingSpace ? String(b.parkingSpace) : ''))
          .filter((id) => mongoose.Types.ObjectId.isValid(id))
      ),
    ];

    const spaceMap = new Map();
    if (validSpaceIds.length > 0) {
      try {
        const spaces = await ParkingSpace.find({ _id: { $in: validSpaceIds } })
          .select('_id title location address city owner')
          .lean();
        spaces.forEach((s) => spaceMap.set(String(s._id), s));
      } catch (spaceErr) {
        logger.warn('[getMyBookings] fallback parkingSpace lookup failed:', spaceErr?.message);
      }
    }

    return rawBookings.map((b) => {
      const spaceId = b?.parkingSpace ? String(b.parkingSpace) : '';
      return {
        ...b,
        parkingSpace: spaceMap.get(spaceId) ?? null,
      };
    });
  }
};

export const getMyBookings = async (req) => {
  const res = createServiceRes();
  try {
    const userId = req.user?._id || req.user?.id;
    if (!userId || (typeof userId === 'string' && !mongoose.Types.ObjectId.isValid(userId))) {
      return res.status(401).json({ message: 'Not authorized, invalid user session' });
    }

    // Parse pagination params
    const page = Math.max(1, parseInt(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit) || 10));
    const skip = (page - 1) * limit;

    // Optional status filter — comma-separated, e.g. `?status=cancelled` or
    // `?status=active,overdue`. Applied BEFORE pagination, so `page=1&limit=10`
    // with a status filter returns page 1 of just that status, not page 1 of
    // everything filtered client-side afterward (which is what made a
    // "Cancelled" tab show empty whenever the first `limit` most-recent
    // bookings — of ANY status — happened not to include a cancelled one).
    const query = { user: userId };
    if (req.query.status) {
      const requested = String(req.query.status)
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const invalid = requested.filter((s) => !VALID_BOOKING_STATUSES.includes(s));
      if (invalid.length > 0) {
        return res.status(400).json({
          message: `Invalid status value(s): ${invalid.join(', ')}`,
          validStatuses: VALID_BOOKING_STATUSES,
        });
      }
      query.status = requested.length === 1 ? requested[0] : { $in: requested };
    }

    // Get total count for pagination (scoped to the same filter as the page)
    const totalCount = await Booking.countDocuments(query);

    const bookings = await fetchMyBookingsSafe(query, skip, limit);

    // Shape the response: add baseAmount and gstAmount at the top level (frontend expects them)
    const shaped = (Array.isArray(bookings) ? bookings : []).map((booking) => {
      const doc = booking.toObject ? booking.toObject() : booking;
      const fb = doc.financialBreakdown;
      const gstTotal = fb
        ? toFiniteNumber(fb.gstOnPlatformFees) +
          toFiniteNumber(fb.gstOnParkingRevenue) +
          toFiniteNumber(fb.gstOnCommission)
        : 0;
      const baseCandidate = fb?.baseRate ?? doc.basePrice ?? 0;
      return {
        ...doc,
        baseAmount: toFiniteNumber(baseCandidate),
        gstAmount: Number(gstTotal.toFixed(2)),
      };
    });

    return res.json({
      bookings: shaped,
      pagination: {
        page,
        limit,
        total: totalCount,
        pages: Math.ceil(totalCount / limit),
        hasMore: page < Math.ceil(totalCount / limit),
      }
    });
  } catch (err) {
    logger.error('getMyBookings error', err);
    return res.status(500).json({ message: 'Failed to get bookings', error: err.message });
  }
};

const autoCancelUnpaidBookings = async () => {
  try {
    const now = new Date();

    const bookings = await Booking.find({
      startTime: { $lt: now },
      paymentStatus: { $ne: "paid" },
      status: { $in: ["pending", "accepted", "confirmed"] },
      paymentMode: { $ne: "pay_out" },
    });

    for (const booking of bookings) {
      // Atomic + conditional: only cancel if it is STILL unpaid, so a payment
      // captured in the same tick is never clobbered back to cancelled (the
      // pay-after-expiry resurrect/double-book bug). No-op returns null -> skip.
      const cancelled = await Booking.findOneAndUpdate(
        { _id: booking._id, paymentStatus: { $ne: "paid" }, status: { $in: ["pending", "accepted", "confirmed"] } },
        { status: "cancelled", cancelledAt: new Date() },
        { new: true }
      );
      if (!cancelled) continue;

      await deleteBookingChatForBooking({ bookingId: booking._id, io: global.io });

      logger.info(`Auto cancelled unpaid booking ${booking._id}`);

      // 🔓 notify all clients
      try {
        if (global.io) {

          const populated = await Booking.findById(booking._id)
            .populate("parkingSpace")
            .populate("user", "name email");

          // update booking everywhere
          global.io.emit("booking-updated", { booking: populated });

            if (booking.providerId) {
    global.io.to(`provider-${booking.providerId}`).emit("provider-bookings", {
      booking: populated,
      type: "created"
    });
  }

          // update parking slot UI
          global.io.emit("parking-slot-freed", {
            parkingId: booking.parkingSpace,
            bookingId: booking._id
          });
        }
      } catch (err) {
        logger.warn("Socket emit error", err);
      }
    }

  } catch (err) {
    logger.error("autoCancelUnpaidBookings error:", err);
  }
};

// run every minute
setInterval(autoCancelUnpaidBookings, 60 * 1000);

// run once when server starts
autoCancelUnpaidBookings();

/**
 * ✅ FIXED: send the correct parking space title + a flattened field
 */
export const getProviderBookings = async (req) => {
  const res = createServiceRes();
  try {
    const providerId = req.user._id;
    const { bookingType, status, parkingSpaceId } = req.query;
    const page = Number.parseInt(req.query.page, 10);
    const requestedLimit = Number.parseInt(req.query.limit, 10) || 15;
    const limit = Math.min(Math.max(requestedLimit, 1), 100);
    const shouldPaginate = Number.isInteger(page) && page > 0;
    const skip = shouldPaginate ? (page - 1) * limit : 0;

    // find this provider's spaces
    const spaces = await ParkingSpace.find({ owner: providerId }).select('_id');
    if (!spaces.length) {
      return res.status(200).json({
        bookings: [],
        statusCounts: { all: 0 },
        ...(shouldPaginate
          ? {
              pagination: {
                currentPage: page,
                totalPages: 1,
                totalBookings: 0,
                limit,
                hasNextPage: false,
                hasPrevPage: false,
              },
            }
          : {}),
      });
    }

    const spaceIds = spaces.map((s) => s._id);
    const bookingQuery = { parkingSpace: { $in: spaceIds } };
    if (['buyer', 'walkin'].includes(bookingType)) {
      bookingQuery.bookingType = bookingType;
    }

    if (parkingSpaceId && spaceIds.some((id) => id.toString() === parkingSpaceId.toString())) {
      bookingQuery.parkingSpace = parkingSpaceId;
    }

    if (status && status !== 'all') {
      if (typeof status === 'string' && status.includes(',')) {
        const statusList = status.split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
        bookingQuery.status = { $in: statusList };
      } else if (Array.isArray(status)) {
        bookingQuery.status = { $in: status.map((s) => String(s).trim().toLowerCase()) };
      } else {
        bookingQuery.status = String(status).trim().toLowerCase();
      }
    }

    // Base query for tab status counts across all bookings for this provider's spaces
    const baseCountQuery = { parkingSpace: { $in: spaceIds } };
    if (['buyer', 'walkin'].includes(bookingType)) {
      baseCountQuery.bookingType = bookingType;
    }
    if (parkingSpaceId && spaceIds.some((id) => id.toString() === parkingSpaceId.toString())) {
      baseCountQuery.parkingSpace = parkingSpaceId;
    }

    // populate the *title* from ParkingSpace (schema uses 'title')
    const bookingFind = Booking.find(bookingQuery)
      .populate('user', 'name email contactNumber')
      .populate('parkingSpace', 'title address') // << title (NOT name)
      .sort('-startTime')
      .lean();

    if (shouldPaginate) {
      bookingFind.skip(skip).limit(limit);
    }

    const [bookings, totalBookings, statusAggregation] = await Promise.all([
      bookingFind,
      shouldPaginate ? Booking.countDocuments(bookingQuery) : Promise.resolve(null),
      Booking.aggregate([
        { $match: baseCountQuery },
        { $group: { _id: '$status', count: { $sum: 1 } } }
      ])
    ]);

    const statusCounts = { all: 0 };
    let totalAll = 0;
    (statusAggregation || []).forEach(({ _id, count }) => {
      if (_id) {
        statusCounts[_id] = count;
        totalAll += count;
      }
    });
    statusCounts.all = totalAll;

    const pairKeys = new Set();
    const userIds = [];
    const bookedSpaceIds = [];

    for (const b of bookings) {
      const userId = b?.user?._id;
      const parkingSpaceId = b?.parkingSpace?._id;
      if (!userId || !parkingSpaceId) continue;

      const userIdString = String(userId);
      const parkingSpaceIdString = String(parkingSpaceId);
      const key = `${userIdString}:${parkingSpaceIdString}`;

      if (!pairKeys.has(key)) {
        pairKeys.add(key);
        userIds.push(userId);
        bookedSpaceIds.push(parkingSpaceId);
      }
    }

    const [bookingInsightRows, ratingInsightRows] = bookings.length
      ? await Promise.all([
          Booking.aggregate([
            {
              $match: {
                user: { $in: userIds },
                parkingSpace: { $in: bookedSpaceIds },
                paymentStatus: 'paid',
              },
            },
            { $sort: { createdAt: -1 } },
            {
              $group: {
                _id: { user: '$user', parkingSpace: '$parkingSpace' },
                totalBookingsForThisParking: { $sum: 1 },
                lastBookingTime: { $first: '$createdAt' },
              },
            },
          ]),
          Rating.aggregate([
            {
              $match: {
                toUser: { $in: userIds },
                parkingSpace: { $in: bookedSpaceIds },
              },
            },
            {
              $group: {
                _id: { user: '$toUser', parkingSpace: '$parkingSpace' },
                averageRating: { $avg: '$score' },
              },
            },
          ]),
        ])
      : [[], []];

    const bookingInsightMap = new Map(
      bookingInsightRows.map((row) => [
        `${String(row._id.user)}:${String(row._id.parkingSpace)}`,
        row,
      ])
    );
    const ratingInsightMap = new Map(
      ratingInsightRows.map((row) => [
        `${String(row._id.user)}:${String(row._id.parkingSpace)}`,
        row,
      ])
    );

    // Shape to add flat fields for the frontend
    const shaped = bookings.map((b) => {
    const addr = b?.parkingSpace?.address || {};

    const parkingSpaceAddress = [
      addr.street,
      addr.city,
      addr.state,
      addr.zipCode,
      addr.country,
    ]
      .filter(Boolean)
      .join(', ');

    const insightKey =
      b?.user?._id && b?.parkingSpace?._id
        ? `${String(b.user._id)}:${String(b.parkingSpace._id)}`
        : null;
    const bookingInsight = insightKey ? bookingInsightMap.get(insightKey) : null;
    const ratingInsight = insightKey ? ratingInsightMap.get(insightKey) : null;
    const totalBookingsForThisParking =
      bookingInsight?.totalBookingsForThisParking || 0;
    const lastBookingTime = bookingInsight?.lastBookingTime || null;
    const averageRating =
      typeof ratingInsight?.averageRating === 'number'
        ? Number(ratingInsight.averageRating.toFixed(1))
        : 0;

    // =========================
    // TEXT
    // =========================
const userName = b?.user?.name || 'This customer';
const parkingName =
  b?.parkingSpace?.title || 'this parking';

const text =
  totalBookingsForThisParking > 0
    ? `${userName} has booked ${parkingName} ${totalBookingsForThisParking} time${
        totalBookingsForThisParking > 1 ? 's' : ''
      }. The most recent booking was on ${
        lastBookingTime
          ? new Date(
              lastBookingTime
            ).toLocaleString('en-IN', {
              day: '2-digit',
              month: 'short',
              year: 'numeric',
              hour: '2-digit',
              minute: '2-digit',
            })
          : 'N/A'
      }.${
        averageRating > 0
          ? ` ${userName} rated the experience ${averageRating} ⭐.`
          : ` ${userName} has not provided a rating yet.`
      }`
    : `No previous booking history available for ${userName}.`;

    return {
      ...b,

      parkingSpaceTitle:
        b?.parkingSpace?.title || null,

      parkingSpaceAddress:
        parkingSpaceAddress || null,

      userParkingInsights: {
        totalBookingsForThisParking,

        lastBookingTime:
          lastBookingTime,

        averageRating,

        text,
      },
    };
  });

    if (global.io) {
      global.io.to(`provider-${providerId}`).emit("provider-bookings", {
        bookings: shaped
      });
    }
    return res.status(200).json({
      bookings: shaped,
      statusCounts,
      ...(shouldPaginate
        ? {
            pagination: {
              currentPage: page,
              totalPages: Math.max(1, Math.ceil(totalBookings / limit)),
              totalBookings,
              limit,
              hasNextPage: page < Math.ceil(totalBookings / limit),
              hasPrevPage: page > 1,
            },
          }
        : {}),
    });
  } catch (err) {
    logger.error('getProviderBookings error', err);
    return res.status(500).json({ message: 'Failed to fetch provider bookings', error: err.message });
  }
};

export const updateBookingStatus = async (req) => {
  const res = createServiceRes();
  try {
    const { status, cancelReason, notifyMessage } = req.body;
    const bookingId = req.params.id;
    const allowed = [
      'pending',
      'accepted',
      'rejected',
      'confirmed',
      'completed',
      'cancelled',
      'overdue',
    ];
    if (!allowed.includes(status))
      return res.status(400).json({ message: 'Invalid status' });

    const booking = await Booking.findById(bookingId).populate('user', 'name email');
    if (!booking) return res.status(404).json({ message: 'Booking not found' });

    // 🔒 Authorization: only the parking space's owner, the booking's
    // assigned provider, or a super admin may change its status. Previously
    // this endpoint trusted `protect` alone — any authenticated user who
    // knew a booking id could cancel or complete someone else's booking.
    // providerId may still be null pre-acceptance (the 'accepted' branch
    // below is what sets it), so ownership is checked against the parking
    // space itself, not just the booking's current providerId.
    if (!req.user?.isSuperAdmin) {
      const isAssignedProvider = booking.providerId && String(booking.providerId) === String(req.user._id);
      let isSpaceOwner = false;
      if (!isAssignedProvider && booking.parkingSpace) {
        const space = await ParkingSpace.findById(booking.parkingSpace).select('owner').lean();
        isSpaceOwner = !!space && String(space.owner) === String(req.user._id);
      }
      if (!isAssignedProvider && !isSpaceOwner) {
        return res.status(403).json({ message: 'Not authorized to update this booking' });
      }
    }

    const previousStatus = booking.status;
    const previousPaymentStatus = booking.paymentStatus;
    booking.status = status;
    if (status === 'accepted') booking.providerId = req.user._id;
    if (status === 'completed') {
      booking.completedAt = new Date();
      if (!booking.endedAt) booking.endedAt = booking.completedAt;
      if (!booking.endTime) booking.endTime = booking.sessionEndAt ?? booking.completedAt;
      if (booking.parkingSpace) {
        try {
          //  await releaseParkingSpot(booking.parkingSpace, booking);
          logger.info('release logic will come here');
        } catch (e) {
          logger.warn('release failed on manual complete', e);
        }
      }
    }

    if (status === 'cancelled') {
      booking.cancelledAt = new Date();
      booking.cancelledBy = req.user._id;

      const validCancelReasons = [
        'user_cancellation',
        'seller_cancellation',
        'admin_cancellation',
        'admin_refund',
        'no_show',
        'no_checkout',
        'payment_expired',
        'slot_expired_before_payment',
        'system'
      ];
      if (cancelReason && validCancelReasons.includes(cancelReason)) {
        booking.cancelReason = cancelReason;
      } else {
        booking.cancelReason = req.user?.isSuperAdmin ? 'admin_cancellation' : 'seller_cancellation';
      }

      const noteText = req.body.cancellationNote || cancelReason;
      if (noteText) {
        booking.cancellationNote = String(noteText).trim();
      }

      // 🔁 free parking slot
      try {
        if (booking.parkingSpace && booking.startTime && booking.endTime) {
          const startDateMidnight = new Date(booking.startTime);
          startDateMidnight.setHours(0, 0, 0, 0);

          await ParkingSpace.findByIdAndUpdate(
            booking.parkingSpace,
            {
              $set: {
                "availability.$[dateElem].slots.$[slotElem].isBooked": false,
              },
            },
            {
              arrayFilters: [
                { "dateElem.date": { $eq: startDateMidnight } },
                {
                  "slotElem.startTime": new Date(booking.startTime),
                  "slotElem.endTime": new Date(booking.endTime),
                },
              ],
            }
          );
          logger.info('[updateBookingStatus] slot freed successfully');
        }
      } catch (err) {
        logger.warn("Slot update warning on cancellation:", err);
      }

      // 💸 Refund the customer. This branch previously did nothing at all —
      // a seller cancelling a paid booking kept the customer's money with
      // no refund record anywhere. Sellers/admins cancel through no fault
      // of the customer, so the revenue engine forces a 100% refund here
      // regardless of the buyer cancellation tiers (see cancelledByRole
      // handling in calculateCancellationBreakdown).
      if ((booking.paymentMethod === "razorpay" || booking.paymentMethod === "cashfree") && previousPaymentStatus === "paid" && (booking.paymentId || booking.cashfreeOrderId || booking.orderId)) {
        const cancelledByRole = req.user?.isSuperAdmin ? 'admin' : 'seller';
        const refundReason = cancelledByRole === 'admin' ? 'admin_cancellation' : 'seller_cancellation';

        try {
          const cancelBreakdown = await calculateCancellationBreakdown({
            booking,
            cancelledByRole,
            cancellationTime: new Date(),
            cancelReason: refundReason,
          });
          const refundAmount = cancelBreakdown.refundAmount;

          let gatewayRefundId = null;
          let isRefundProcessed = false;
          let refundError = null;
          try {
            if (refundAmount > 0) {
              if (booking.paymentMethod === "cashfree") {
                const cfOrderId = booking.cashfreeOrderId || booking.orderId;
                const cfRefund = await processCashfreeRefund({
                  orderId: cfOrderId,
                  refundAmount,
                  refundId: `rf_${String(booking._id).slice(-8)}_${Date.now().toString().slice(-6)}`,
                  refundNote: refundReason,
                });
                gatewayRefundId = cfRefund?.cf_refund_id ? String(cfRefund.cf_refund_id) : null;
                isRefundProcessed = String(cfRefund?.refund_status || '').toUpperCase() === 'SUCCESS';
              } else {
                const response = await axios.post(
                  `https://api.razorpay.com/v1/payments/${booking.paymentId}/refund`,
                  { amount: Math.round(refundAmount * 100), speed: "optimum" },
                  {
                    auth: {
                      username: process.env.RAZORPAY_KEY_ID,
                      password: process.env.RAZORPAY_KEY_SECRET,
                    },
                  }
                );
                gatewayRefundId = response.data?.id || null;
                isRefundProcessed = response.data?.status === "processed";
              }
            }
          } catch (err) {
            refundError = err?.response?.data || err.message;
            logger.error("❌ REFUND ERROR (seller cancel, cancel still proceeds, refund marked pending):", refundError);
          }

          applyRefundToBooking({
            booking,
            refundAmount,
            refundPercent: cancelBreakdown.refundPercent,
            reason: refundReason,
            message: refundError
              ? "Booking cancelled by the parking provider. Your refund is being processed and will reflect within 2-3 working days."
              : (booking.cancellationNote || null),
            razorpayRefundId: gatewayRefundId,
            status: gatewayRefundId
              ? (isRefundProcessed ? "processed" : "pending")
              : (refundAmount > 0 ? "pending" : "not_applicable"),
            processedAt: gatewayRefundId ? new Date() : null,
            refundedBy: req.user._id,
            cancelBreakdown,
          });

          if (isRefundProcessed) {
            booking.paymentStatus = "refunded";
          }
        } catch (rfErr) {
          logger.error('[updateBookingStatus] calculateCancellationBreakdown error:', rfErr);
        }
      }
    }

    await booking.save();

    setImmediate(() => {
      triggerRetrainForBooking(booking).catch(() => {});
    });
    
    try {
      await AuditLog.create({
        entityType: 'booking',
        entityId: booking._id,
        action: 'status_update',
        previousState: { status: previousStatus },
        newState: { status: booking.status },
        performedBy: req.user._id,
        source: 'api'
      });
    } catch (auditErr) {
      logger.warn("Failed to create AuditLog", auditErr);
    }

    if (['completed', 'cancelled'].includes(status)) {
      try {
        await deleteBookingChatForBooking({ bookingId: booking._id, io: global.io });
      } catch (chatErr) {
        logger.warn('[updateBookingStatus] deleteBookingChat error', chatErr);
      }
    }

    // Emit via Socket.IO if needed
    try {
      if (global.io) {
        const populated = await Booking.findById(booking._id)
          .populate('parkingSpace')
          .populate('user', 'name email');
        global.io.emit('booking-updated', { booking: populated });

          if (booking.providerId) {
    global.io.to(`provider-${booking.providerId}`).emit("provider-bookings", {
      booking: populated,
      type: "updated"
    });
  }
    }
    } catch (emitErr) {
      logger.warn('[updateBookingStatus] emit error', emitErr);
    }

    // ✅ Send FCM Notification
    try {
      const userId = booking.user?._id;
      if (userId) {
        const userTokens = await UserToken.find({ userId }).select('token -_id');
        const tokens = userTokens.map((t) => t.token);

        if (tokens.length > 0) {
          const title = `Booking ${status}`;
          const body = notifyMessage || `Your booking has been ${status}.`;

          if (tokens.length === 1) {
            await NotificationService.sendToDevice(tokens[0], title, body);
          } else {
            await NotificationService.sendToMultiple(tokens, title, body);
          }

          logger.info(`[FCM] Sent '${status}' notification to user ${userId}`);
        } else {
          logger.warn(`[FCM] No tokens found for user ${userId}`);
        }
      }
    } catch (notifErr) {
      logger.error('[updateBookingStatus] Notification error', notifErr);
    }

    const freshBooking = await Booking.findById(booking._id)
      .populate('parkingSpace')
      .populate('user', 'name email');

    return res.status(200).json({
      success: true,
      message: 'Booking status updated successfully',
      booking: freshBooking,
    });
  } catch (error) {
    logger.error('updateBookingStatus error', error);
    return res
      .status(500)
      .json({ success: false, message: 'Failed to update booking status', error: error.message });
  }
};

export const getBookingById = async (req) => {
  const res = createServiceRes();
  try {
    const booking = await Booking.findById(req.params.id).populate('parkingSpace').populate('user', 'name email');
    if (!booking) return res.status(404).json({ message: 'Booking not found' });

    const parkingSpace = booking.parkingSpace;
    const isOwner =
      parkingSpace && parkingSpace.owner && parkingSpace.owner.toString() === req.user._id.toString();
    // `.populate('user', 'name email')` above turns booking.user into a full
    // User *document* (confirmed by logging it: `{ _id: ObjectId(...), name:
    // 'Vaibhav' }`), not a raw ObjectId. Calling `.toString()` on that
    // populated document does NOT yield the hex id string the way it does
    // on an ObjectId, so `booking.user.toString() === req.user._id.toString()`
    // was false for every real buyer. Comparing `booking.user._id` (the
    // actual ObjectId) fixes it — and falls back to `booking.user` itself
    // in case this function is ever called on a non-populated booking.
    const bookingUserId = booking.user && (booking.user._id || booking.user);
    const isBuyer = bookingUserId && bookingUserId.toString() === req.user._id.toString();

    // Previously commented out — any authenticated user could fetch ANY
    // booking's full details by ID (OTPs, contact number, vehicle number,
    // ...) regardless of whether they had any relation to it. The isOwner
    // redaction branch below only ever protected the owner's view of
    // secondOtp; it did nothing for a wholly unrelated third party, since
    // `isOwner` is false for them too and nothing blocked the request.
    if (!isBuyer && !isOwner && !req.user.isSuperAdmin) {
      return res.status(403).json({ message: 'Not authorized to view this booking' });
    }

    const bookingData = booking.toObject();
    if (isOwner && !isBuyer) {
      delete bookingData.secondOtp;
      delete bookingData.secondOtpExpires;
    }

    return res.json(bookingData);
  } catch (err) {
    logger.error('getBookingById error', err);
    return res.status(500).json({ message: 'Failed to get booking', error: err.message });
  }
};


export const deleteById = async (req) => {
  const res = createServiceRes();
  try {
    const { bookingId } = req.params;
    const requesterId = req.user._id;

    // ✅ validate id
    if (!mongoose.Types.ObjectId.isValid(bookingId)) {
      return res.status(400).json({ message: "Invalid booking id" });
    }

    // Atomic lock & state check to prevent double-refund race conditions (Issue 4)
    const claimedBooking = await Booking.findOneAndUpdate(
      {
        _id: bookingId,
        user: requesterId,
        status: { $nin: ["completed", "active", "overdue", "cancelled", "cancellation_pending"] },
        paymentStatus: { $ne: "refunded" },
      },
      {
        $set: { status: "cancellation_pending" },
      },
      { new: true }
    );

    if (!claimedBooking) {
      const existing = await Booking.findById(bookingId);
      if (!existing) return res.status(404).json({ message: "Booking not found" });
      if (!existing.user || existing.user.toString() !== requesterId.toString()) {
        return res.status(403).json({ message: "Not authorized" });
      }
      return res.status(400).json({
        message: `Cannot cancel booking in status '${existing.status}' or refund already in progress`,
      });
    }

    const booking = claimedBooking;

    // ⏱ calculate hours
    let hoursUntilStart = Infinity;
    if (booking.startTime) {
      const startTs = new Date(booking.startTime).getTime();
      if (!isNaN(startTs)) {
        hoursUntilStart = (startTs - Date.now()) / (1000 * 60 * 60);
      }
    }

    if (hoursUntilStart <= 1) {
      return res.status(400).json({
        message: "Cancellation not allowed within 1 hour",
      });
    }

    // 🎯 Use Configurable Revenue Engine for cancellation rules & refund breakdown
    const cancelBreakdown = await calculateCancellationBreakdown({
      booking,
      cancelledByRole: req?.user?.role || 'buyer',
      cancellationTime: new Date(),
      cancelReason: 'user_cancellation'
    });
    const refundPercent = cancelBreakdown.refundPercent;
    let refundAmount = cancelBreakdown.refundAmount;

    // Attempt the Razorpay refund, but NEVER let its failure abort the cancel.
    // Decoupling: a transient Razorpay error must not leave the user with an
    // un-cancelled booking and a stuck button. If the refund fails, we still
    // cancel + free the slot and mark the refund 'pending' for follow-up
    // (surfaced in the admin refund panel), returning 200 so the user isn't
    // blocked. The retained slot cannot be double-booked once cancelled.
    let gatewayRefundId = null;
    let isRefundProcessed = false;
    let refundError = null;
    const isOnlineGateway = booking.paymentMethod === "razorpay" || booking.paymentMethod === "cashfree";

    try {
      if (
        isOnlineGateway &&
        booking.paymentStatus === "paid" &&
        refundAmount > 0
      ) {
        if (booking.paymentMethod === "cashfree") {
          const cfOrderId = booking.cashfreeOrderId || booking.orderId;
          if (cfOrderId) {
            const cfRefund = await processCashfreeRefund({
              orderId: cfOrderId,
              refundAmount,
              refundId: `rf_${String(booking._id).slice(-8)}_${Date.now().toString().slice(-6)}`,
              refundNote: "user_cancellation",
            });
            gatewayRefundId = cfRefund?.cf_refund_id ? String(cfRefund.cf_refund_id) : null;
            isRefundProcessed = String(cfRefund?.refund_status || '').toUpperCase() === 'SUCCESS';
          }
        } else if (booking.paymentId) {
          const response = await axios.post(
            `https://api.razorpay.com/v1/payments/${booking.paymentId}/refund`,
            {
              amount: Math.round(refundAmount * 100),
              speed: "optimum",
            },
            {
              auth: {
                username: process.env.RAZORPAY_KEY_ID,
                password: process.env.RAZORPAY_KEY_SECRET,
              },
            }
          );

          gatewayRefundId = response.data?.id || null;
          isRefundProcessed = response.data?.status === "processed";
        }
      }
    } catch (err) {
      refundError = err?.response?.data || err.message;
      logger.error("❌ REFUND ERROR (cancel still proceeds, refund marked pending):", refundError);
    }

    // ✅ Cancel the booking REGARDLESS of refund outcome.
    booking.status = "cancelled";
    booking.cancelledAt = new Date();
    booking.cancelledBy = requesterId;
    booking.cancelReason = "user_cancellation";

    const refundInitiated = isOnlineGateway && booking.paymentStatus === "paid" && refundAmount > 0;

    applyRefundToBooking({
      booking,
      refundAmount,
      refundPercent,
      reason: "user_cancellation",
      message: refundError
        ? "Booking cancelled. Your refund is being processed and will reflect within 2-3 working days."
        : null,
      razorpayRefundId: gatewayRefundId,
      status: gatewayRefundId
        ? (isRefundProcessed ? "processed" : "pending")
        : (refundInitiated ? "pending" : "not_applicable"),
      processedAt: gatewayRefundId ? new Date() : null,
      refundedBy: requesterId,
      cancelBreakdown,
    });

    if (isRefundProcessed) {
      booking.paymentStatus = "refunded";
    }

    // 🔁 free parking slot
    try {
      if (booking.parkingSpace && booking.startTime && booking.endTime) {
        const startDateMidnight = new Date(booking.startTime);
        startDateMidnight.setHours(0, 0, 0, 0);

        await ParkingSpace.findByIdAndUpdate(
          booking.parkingSpace,
          {
            $set: {
              "availability.$[dateElem].slots.$[slotElem].isBooked": false,
            },
          },
          {
            arrayFilters: [
              { "dateElem.date": { $eq: startDateMidnight } },
              {
                "slotElem.startTime": new Date(booking.startTime),
                "slotElem.endTime": new Date(booking.endTime),
              },
            ],
          }
        );
      }
    } catch (err) {
      logger.warn("Slot update warning:", err);
    }

    await booking.save();
    await deleteBookingChatForBooking({ bookingId: booking._id, io: global.io });

    // 🔔 notification
    try {
      const userId = booking.user;
      if (userId) {
        const tokens = (await UserToken.find({ userId })).map((t) => t.token);

        if (tokens.length > 0) {
          const title = "Booking Cancelled";
          const body = `Refund: ₹${refundAmount.toFixed(2)} (${refundPercent}%)`;

          await NotificationService.sendToMultiple(tokens, title, body);
        }
      }
    } catch (err) {
      logger.error("Notification error:", err);
    }

    return res.status(200).json({
      success: true,
      message: refundError
        ? "Booking cancelled. Your refund is being processed and will reflect within 2-3 working days."
        : "Booking cancelled and refund initiated.",
      refund: booking.refund,
      booking,
    });

  } catch (err) {
    logger.error("deleteById error:", err);

    return res.status(500).json({
      success: false,
      message: "Failed to cancel booking",
      error: err.message,
    });
  }
};

export const generateOTP = async (req) => {
  const res = createServiceRes();
  try {
    const bookingId = req.params.id;
    const userId = req.user._id;

    const booking = await Booking.findById(bookingId);
    if (!booking) return res.status(404).json({ message: 'Booking not found' });

    if (booking.user.toString() !== userId.toString())
      return res.status(403).json({ message: 'Not authorized to generate OTP for this booking' });

    if (booking.paymentStatus !== 'paid')
      return res.status(400).json({ message: 'OTP can be generated only for paid bookings' });

    const expiresAt = null;
    const targetPhone = await resolveBookingOtpPhone(booking);
    logger.info("[generateOTP] phone resolved", {
      bookingId: booking._id.toString(),
      status: booking.status,
      paymentStatus: booking.paymentStatus,
      hasContactNumber: Boolean(booking.contactNumber),
      hasTargetPhone: Boolean(targetPhone),
    });
    if (!targetPhone) {
      return res.status(400).json({ message: 'Customer phone number not found for this booking' });
    }
    // ✅ CASE 1: SECOND OTP (checkout)
    if (booking.status === 'active' || (booking.status === 'overdue' && booking.paymentStatus === 'paid')) {

      let otp = booking.secondOtp;

      // ✅ Generate only if not exists
      if (!otp) {
        otp = generateSecureOtp(6);
        booking.secondOtp = otp;
        booking.secondOtpExpires = expiresAt;
        await booking.save();
      }
      booking.secondOtpPhone = normalizePhoneNumber(targetPhone) || null;
      await booking.save();

      // const smsDelivery = await sendBookingOtpSms({
      //   to: targetPhone,
      //   otp,
      // });
      // logger.info("[generateOTP] checkout otp sms result", {
      //   bookingId: booking._id.toString(),
      //   sent: Boolean(smsDelivery),
      // });

      try {
        if (global.io) {
          const populated = await Booking.findById(booking._id)
            .populate('parkingSpace')
            .populate('user', 'name email');

          global.io.emit('booking-updated', { booking: populated });
        }
      } catch (e) {
        logger.warn('generateOTP emit', e);
      }

      return res.status(200).json({
        otp,
        expiresAt: booking.secondOtpExpires,
        bookingId: booking._id,
        type: 'second'
      });

    } else {

      // ✅ CASE 2: PRIMARY OTP (check-in)
      let otp = booking.otp;

      // ✅ Generate only if not exists
      if (!otp) {
        otp = generateSecureOtp(6);
        booking.otp = otp;
        booking.otpExpires = expiresAt;
        booking.otpVerified = false;
        await booking.save();
      }
      booking.otpPhone = normalizePhoneNumber(targetPhone) || null;
      await booking.save();

      // const smsDelivery = await sendBookingOtpSms({
      //   to: targetPhone,
      //   otp,
      // });
      // logger.info("[generateOTP] checkin otp sms result", {
      //   bookingId: booking._id.toString(),
      //   sent: Boolean(smsDelivery),
      // });

      try {
        if (global.io) {
          const populated = await Booking.findById(booking._id)
            .populate('parkingSpace')
            .populate('user', 'name email');

          global.io.emit('booking-updated', { booking: populated });
        }
      } catch (e) {
        logger.warn('generateOTP emit', e);
      }

      return res.status(200).json({
        otp,
        expiresAt: booking.otpExpires,
        bookingId: booking._id,
        type: 'primary'
      });
    }

  } catch (err) {
    logger.error('generateOTP error', err);
    return res.status(500).json({
      message: 'Failed to generate OTP',
      error: err.message
    });
  }
};

export const verifyOTP = async (req) => {
  const res = createServiceRes();
  try {
    const bookingId = req.params.id;
    let { otp } = req.body;
    const providerId = req.user._id;

    if (otp === undefined || otp === null) return res.status(400).json({ message: 'OTP is required' });
    otp = otp.toString().trim();

    const booking = await Booking.findById(bookingId)
      .populate({ path: 'parkingSpace', populate: { path: 'owner', select: '_id name email' } })
      .populate('user', 'name email');
    if (!booking) return res.status(404).json({ message: 'Booking not found' });

    // Authorization
    let isAuthorized = false;
    if (booking.providerId) {
      isAuthorized = booking.providerId.toString() === providerId.toString();
    } else if (booking.parkingSpace && booking.parkingSpace.owner) {
      isAuthorized = booking.parkingSpace.owner._id.toString() === providerId.toString();
    }
    if (!isAuthorized) return res.status(403).json({ message: 'Not authorized' });

    // if (booking.otpProvider === 'twilio_verify') {
    //   let phone = booking.otpPhone || booking.contactNumber || '';
    //   if (!phone && booking.user?._id) {
    //     const customer = await ParkFinderSecondUser.findById(booking.user._id).select('phone');
    //     phone = customer?.phone || '';
    //   }
    //   const approved = await verifyTwilioCode({ to: phone, code: otp });
    //   if (!approved) return res.status(400).json({ message: 'Invalid OTP' });
    // } else {
    //   // Ensure local OTP exists
    //   if (!booking.otp) return res.status(400).json({ message: 'OTP not generated for this booking' });
    //   // if (new Date(booking.otpExpires) < new Date()) return res.status(400).json({ message: 'OTP expired' });
    //   if (booking.otp.toString().trim() !== otp) return res.status(400).json({ message: 'Invalid OTP' });
    // }

    if (!booking.otp) {
  return res.status(400).json({ message: "OTP not generated" });
}

if (booking.otpLocked || (booking.otpAttempts || 0) >= 5) {
  booking.otpLocked = true;
  await booking.save();
  return res.status(403).json({ message: "Too many failed attempts. Check-in OTP is locked. Please request a new OTP." });
}

if (!timingSafeMatch(booking.otp.toString(), otp)) {
  booking.otpAttempts = (booking.otpAttempts || 0) + 1;
  if (booking.otpAttempts >= 5) booking.otpLocked = true;
  await booking.save();
  const remaining = Math.max(0, 5 - booking.otpAttempts);
  return res.status(400).json({ message: `Invalid OTP. ${remaining} attempts remaining.` });
}
booking.otpAttempts = 0;
booking.otpLocked = false;


    // Enforce start window (15 minutes before startTime)
    if (booking.startTime) {
      const startTs = new Date(booking.startTime).getTime();
      const earliest = startTs - 15 * 60 * 1000;
      if (Date.now() < earliest) {
        return res.status(400).json({ message: 'Too early to verify OTP. Verification opens 15 minutes before start time.' });
      }
    }

    if (['accepted', 'confirmed'].includes(booking.status)) {
      booking.status = 'active';
      booking.otpVerified = true;
      booking.startedAt = new Date();

      // let sessionMs = 60 * 60 * 1000;
      // if (booking.startTime && booking.endTime) {
      //   const delta = new Date(booking.endTime).getTime() - new Date(booking.startTime).getTime();
      //   sessionMs = delta > 0 ? delta : sessionMs;
      // }

      // booking.sessionEndAt = new Date(booking.startedAt.getTime() + sessionMs);

      if (booking.endTime) {
  booking.sessionEndAt = new Date(booking.endTime);
} else {
  booking.sessionEndAt = new Date(
    booking.startedAt.getTime() + 60 * 60 * 1000
  );
}

      booking.otp = null;
      booking.otpProvider = 'local';
      booking.otpPhone = null;
      booking.otpExpires = null;

      await booking.save();
      setImmediate(() => {
        triggerRetrainForBooking(booking, booking.parkingSpace).catch(() => {});
      });

      // schedule to mark overdue later (best-effort)
      const msUntilEnd = booking.sessionEndAt.getTime() - Date.now();
      if (msUntilEnd > 0) {
        if (bookingTimers.has(booking._id.toString())) {
          clearTimeout(bookingTimers.get(booking._id.toString()));
          bookingTimers.delete(booking._id.toString());
        }
        // const t = setTimeout(() => cleanupOverdueBookings().catch(logger.error), msUntilEnd);
        // bookingTimers.set(booking._id.toString(), t);
      } else {
        booking.status = 'overdue';
        await booking.save();
      }

      try {
        if (global.io) {
          const populated = await Booking.findById(booking._id).populate('parkingSpace').populate('user', 'name email');
          global.io.emit('booking-updated', { booking: populated });

            if (booking.providerId) {
    global.io.to(`provider-${booking.providerId}`).emit("provider-bookings", {
      booking: populated,
      type: "updated"
    });
  }
        }
      } catch (emitErr) {
        logger.warn('[verifyOTP] emit error', emitErr);
      }

      const populated = await Booking.findById(booking._id).populate('parkingSpace').populate('user', 'name email');
      return res.status(200).json({ message: 'OTP verified and session started', booking: populated });
    }

    // Backwards-compat: if active and primary OTP used to finish in old flow
    if (booking.status === 'active') {
      booking.status = 'completed';
      booking.completedAt = new Date();
      booking.sessionEndAt =
        booking.sessionEndAt && new Date(booking.sessionEndAt) > new Date() ? booking.sessionEndAt : new Date();
      booking.otp = null;
      booking.otpProvider = 'local';
      booking.otpPhone = null;
      booking.otpExpires = null;
      booking.otpVerified = true;
      await booking.save();
      await sendNotificationToUser(
  booking,
  "Check-in Successful",
  "Your parking session has started successfully."
);

      if (bookingTimers.has(booking._id.toString())) {
        clearTimeout(bookingTimers.get(booking._id.toString()));
        bookingTimers.delete(booking._id.toString());
      }

      // if (booking.parkingSpace) await releaseParkingSpot(booking.parkingSpace, booking);

      try {
        if (global.io) {
          const populated = await Booking.findById(booking._id).populate('parkingSpace').populate('user', 'name email');
          global.io.emit('booking-updated', { booking: populated });
        }
      } catch (emitErr) {
        logger.warn('[verifyOTP-complete] emit error', emitErr);
      }

      const populated = await Booking.findById(booking._id).populate('parkingSpace').populate('user', 'name email');
      return res.status(200).json({ message: 'OTP verified — booking completed', booking: populated });
    }

    return res.status(400).json({ message: 'Booking must be accepted, confirmed or active to verify OTP' });
  } catch (err) {
    logger.error('verifyOTP error:', err);
    return res.status(500).json({ message: 'Failed to verify OTP', error: err.message });
  }
};

export const verifySecondOtp = async (req) => {
  const res = createServiceRes();
  try {
    const bookingId = req.params.id;
    let { otp } = req.body;
    const providerId = req.user._id;

    if (otp === undefined || otp === null) return res.status(400).json({ message: 'OTP is required' });
    otp = otp.toString().trim();

    const booking = await Booking.findById(bookingId)
      .populate({ path: 'parkingSpace', populate: { path: 'owner', select: '_id name email' } })
      .populate('user', 'name email');

    if (!booking) return res.status(404).json({ message: 'Booking not found' });

    let isAuthorized = false;
    if (booking.providerId) {
      isAuthorized = booking.providerId.toString() === providerId.toString();
    } else if (booking.parkingSpace && booking.parkingSpace.owner) {
      isAuthorized = booking.parkingSpace.owner._id.toString() === providerId.toString();
    }
    if (!isAuthorized) return res.status(403).json({ message: 'Not authorized to verify OTP for this booking' });

    if (!['active', 'overdue'].includes(booking.status))
      return res.status(400).json({ message: 'Booking must be active or overdue to verify second OTP' });
    if (booking.status === 'overdue' && !booking.overdueFinePaid) {
      return res.status(400).json({
        message: 'Overdue payment pending. Complete overdue payment first.',
        paymentRequired: true,
        fineRequired: true,
      });
    }

    if (!booking.secondOtp) {
  return res.status(400).json({ message: "Second OTP not generated" });
}

if (booking.secondOtpLocked || (booking.secondOtpAttempts || 0) >= 5) {
  booking.secondOtpLocked = true;
  await booking.save();
  return res.status(403).json({ message: "Too many failed attempts. Check-out OTP is locked. Please request a new OTP." });
}

if (!timingSafeMatch(booking.secondOtp.toString(), otp)) {
  booking.secondOtpAttempts = (booking.secondOtpAttempts || 0) + 1;
  if (booking.secondOtpAttempts >= 5) booking.secondOtpLocked = true;
  await booking.save();
  const remaining = Math.max(0, 5 - booking.secondOtpAttempts);
  return res.status(400).json({ message: `Invalid OTP. ${remaining} attempts remaining.` });
}
booking.secondOtpAttempts = 0;
booking.secondOtpLocked = false;

    booking.status = 'completed';
    booking.completedAt = new Date();

    if (!booking.endedAt) booking.endedAt = booking.sessionEndAt ? booking.sessionEndAt : booking.completedAt;
    if (!booking.endTime) booking.endTime = booking.sessionEndAt ? booking.sessionEndAt : booking.completedAt;

    booking.secondOtp = null;
    booking.secondOtpProvider = 'local';
    booking.secondOtpPhone = null;
    booking.secondOtpExpires = null;
    booking.otpVerified = true;

    await booking.save();
    setImmediate(() => {
      triggerRetrainForBooking(booking, booking.parkingSpace).catch(() => {});
    });
    await deleteBookingChatForBooking({ bookingId: booking._id, io: global.io });
    await sendNotificationToUser(
  booking,
  "Check-out Successful",
  "Your parking session has ended ."
);

    try {
      if (bookingTimers && bookingTimers.has(booking._id.toString())) {
        clearTimeout(bookingTimers.get(booking._id.toString()));
        bookingTimers.delete(booking._id.toString());
      }
    } catch (e) {
      logger.warn('Failed to clear booking timer after completion', e);
    }

    // if (booking.parkingSpace) await releaseParkingSpot(booking.parkingSpace, booking);

    try {
      if (global.io) {
        const populated = await Booking.findById(booking._id).populate('parkingSpace').populate('user', 'name email');
        global.io.emit('booking-updated', { booking: populated });
        if (booking.user) global.io.to(booking.user.toString()).emit('booking-completed', { bookingId: booking._id.toString() });
      }
    } catch (emitErr) {
      logger.warn('verifySecondOtp emit/release error', emitErr);
    }

    const populated = await Booking.findById(booking._id).populate('parkingSpace').populate('user', 'name email');
    return res.status(200).json({ message: 'Second OTP verified and booking completed', booking: populated });
  } catch (err) {
    logger.error('verifySecondOtp error:', err);
    return res.status(500).json({ message: 'Failed to verify second OTP', error: err.message });
  }
};

export const extendBooking = async (req) => {
  const res = createServiceRes();
  try {
    const bookingId = req.params.id;
    const hoursToAdd = Number(req.body.hours ?? 1);
    if (!mongoose.Types.ObjectId.isValid(bookingId)) return res.status(400).json({ message: 'Invalid booking id' });

    const lockKey = `lock:parking_extend:${bookingId}`;

    await withLock(lockKey, 5000, async () => {
      const booking = await Booking.findById(bookingId);
      if (!booking) throw new Error('Booking not found');

      const currentEnd = booking.endTime ? new Date(booking.endTime) : new Date();
      const newEnd = new Date(currentEnd.getTime() + hoursToAdd * 60 * 60 * 1000);

      const parking = await ParkingSpace.findById(booking.parkingSpace);
      if (!parking) throw new Error("Parking space not found");

      const bufferMs = 60 * 1000;
      const searchEnd = new Date(newEnd.getTime() + bufferMs);

      // Check overlaps for the newly added time window only (currentEnd -> new
      // end) — this booking's own current window isn't re-checked against
      // itself, hence excludeBookingId.
      const avail = await getAvailability(parking, {
        vehicleType: booking.vehicleType,
        start: currentEnd,
        end: searchEnd,
        excludeBookingId: booking._id,
      });

      if (avail.available <= 0) {
        throw new Error('No slots available to extend for the requested time');
      }

      booking.endTime = newEnd.toISOString();
      if (booking.status === 'active') {
        booking.sessionEndAt = newEnd;
      }

      await booking.save();

      try {
        if (global.io) {
          const populated = await Booking.findById(booking._id).populate('parkingSpace').populate('user', 'name email');
          global.io.emit('booking-updated', { booking: populated });
        }
      } catch (emitErr) {
        logger.warn('[extendBooking] emit error', emitErr);
      }
    });

    const freshBooking = await Booking.findById(bookingId);
    return res.status(200).json(freshBooking);
  } catch (error) {
    if (error.message === 'Booking not found') return res.status(404).json({ message: error.message });
    if (error.message === 'No slots available to extend for the requested time') return res.status(400).json({ message: error.message });
    logger.error('extendBooking error', error);
    return res.status(500).json({ message: 'Server error', error: error.message });
  }
};

export const getMyAllPasses = async (req) => {
  const res = createServiceRes();
  try {
    const bookings = await Booking.find({
      user: req.user._id,
      isPass: true
    })
    .populate("parkingSpace", "title address")
    .sort("-createdAt");

    if (!bookings.length) {
      return res.status(404).json({
        message: "No passes found"
      });
    }

    const formatted = bookings.map(b => ({
      bookingId: b._id,

      passCode: b.passCode,
      passType: b.passType,

      validFrom: b.passStart,
      validTill: b.passEnd,

      status: b.status,
      isActive: b.isCurrentlyParked,

      vehicleNumber: b.vehicleNumber,
      vehicleType: b.vehicleType,

      totalEntries: b.passUsage.length,

      // ✅ NEW: payment info
      payment: {
        status: b.paymentStatus,
        method: b.paymentMethod,
        amount: b.totalPrice,
        orderId: b.orderId,
        paymentId: b.paymentId
      },

      parking: b.parkingSpace
    }));

    return res.json({
      totalPasses: formatted.length,
      passes: formatted
    });

  } catch (err) {
    return res.status(500).json({ message: err.message });
  }
};

export const getMyPassDetails = async (req) => {
  const res = createServiceRes();
  try {
    const booking = await Booking.findOne({
      _id: req.params.id,
      user: req.user._id,
      isPass: true
    }).populate("parkingSpace", "title address");

    if (!booking) {
      return res.status(404).json({ message: "Pass not found" });
    }

    return res.json({
      passCode: booking.passCode,
      passType: booking.passType,
      validFrom: booking.passStart,
      validTill: booking.passEnd,

      status: booking.status,
      isActive: booking.isCurrentlyParked,

      // ✅ NEW: payment details
      payment: {
        status: booking.paymentStatus,
        method: booking.paymentMethod,
        amount: booking.totalPrice,
        orderId: booking.orderId,
        paymentId: booking.paymentId
      },

      usage: {
        totalEntries: booking.passUsage.length,
        history: booking.passUsage
      },

      parking: booking.parkingSpace
    });

  } catch (err) {
    return res.status(500).json({ message: err.message });
  }
};

export const getProviderPassBookings = async (req) => {
  const res = createServiceRes();
  try {
    const providerId = req.user._id;

    const bookings = await Booking.find({
      providerId,
      isPass: true
    })
    .populate("user", "name email")
    .sort("-createdAt");

    const formatted = bookings.map(b => ({

      bookingId: b._id,

      // 👤 USER INFO
      name: b.user?.name,
      email: b.user?.email,

      // 🚗 VEHICLE
      vehicleNumber: b.vehicleNumber,
      vehicleType: b.vehicleType,

      // 📌 STATUS
      status: b.status,
      paymentStatus: b.paymentStatus,
      isCurrentlyParked: b.isCurrentlyParked,

      // 🔁 ACTION
      action: b.isCurrentlyParked ? "checkout" : "checkin",

      // 🔑 PASS
      passCode: b.passCode,
      passType: b.passType,

      // ⏱️ TIME
      validFrom: b.passStart,
      validTill: b.passEnd,

      // 📊 USAGE
      totalEntries: b.passUsage?.length || 0,

      // 🕒 OPTIONAL LAST ACTIVITY (VERY USEFUL)
      lastEntry: b.passUsage?.length
        ? b.passUsage[b.passUsage.length - 1]
        : null
    }));

    return res.json({
      total: formatted.length,
      bookings: formatted
    });

  } catch (err) {
    return res.status(500).json({ message: err.message });
  }
};

export const getPassHistory = async (req) => {
  const res = createServiceRes();
  try {
    const booking = await Booking.findById(req.params.id);

    if (!booking || !booking.isPass) {
      return res.status(404).json({ message: "Pass not found" });
    }

    // allow both user & provider
    if (
      booking.user.toString() !== req.user._id.toString() &&
      booking.providerId.toString() !== req.user._id.toString()
    ) {
      return res.status(403).json({ message: "Not authorized" });
    }

    const history = booking.passUsage.map(entry => {
      const duration =
        entry.checkOutTime && entry.checkInTime
          ? (new Date(entry.checkOutTime) - new Date(entry.checkInTime)) / (1000 * 60)
          : null;

      return {
        checkIn: entry.checkInTime,
        checkOut: entry.checkOutTime,
        durationMinutes: duration
      };
    });

    return res.json({
      totalEntries: booking.passUsage.length,
      history
    });

  } catch (err) {
    return res.status(500).json({ message: err.message });
  }
};

export const passCheckin = async (req) => {
  const res = createServiceRes();
  const { bookingId, passCode } = req.body;

  const booking = await Booking.findById(bookingId);

  if (!booking || !booking.isPass) {
    return res.status(400).json({ message: "Invalid pass booking" });
  }

  if (booking.passCode !== passCode) {
    return res.status(400).json({ message: "Invalid pass code" });
  }

  if (booking.isCurrentlyParked) {
    return res.status(400).json({ message: "Already checked-in" });
  }

  if (new Date() > booking.passEnd) {
    return res.status(400).json({ message: "Pass expired" });
  }

  const lockKey = `lock:parking_pass:${booking.parkingSpace}:${booking.vehicleType}`;

  try {
    await withLock(lockKey, 5000, async () => {
      const parking = await ParkingSpace.findById(booking.parkingSpace);
      if (!parking) throw new Error("Parking space not found");

      const capacity = getCapacity(parking, booking.vehicleType);
      
      const now = new Date();
      // Count currently occupied spots
      const overlappingCount = await Booking.countDocuments({
        parkingSpace: booking.parkingSpace,
        vehicleType: booking.vehicleType,
        $or: [
          { status: 'overdue' },
          { bookingType: 'walkin', paymentMode: 'pay_out', status: 'active' },
          {
            status: { $in: ['accepted', 'active'] }, // currently parked or about to park
            paymentStatus: "paid",
            startTime: { $lte: now },
            sessionEndAt: { $gt: now },
            isPass: { $ne: true } // passes are handled by isCurrentlyParked flag, but let's count regular bookings
          },
        ]
      });

      // Count currently active passes
      const activePasses = await Booking.countDocuments({
        parkingSpace: booking.parkingSpace,
        vehicleType: booking.vehicleType,
        isPass: true,
        isCurrentlyParked: true
      });

      if (overlappingCount + activePasses >= capacity) {
        throw new Error("Parking full, no slots available for pass entry");
      }

      booking.passUsage.push({
        checkInTime: new Date()
      });

      booking.isCurrentlyParked = true;
      await booking.save();
    });
  } catch (err) {
    if (err.message === "Parking full, no slots available for pass entry") {
      return res.status(400).json({ message: err.message });
    }
    throw err;
  }
  
  // 🔥 SOCKET (TARGETED ONLY)
if (global.io) {
  const payload = {
    bookingId: booking._id,
    isCurrentlyParked: true,
    totalEntries: booking.passUsage.length,
    lastEntry: booking.passUsage.at(-1),
    type: "checkin"
  };

  // ✅ USER
  global.io.to(`user-${booking.user}`).emit("pass-update", payload);

  // ✅ SELLER
  global.io.to(`provider-${booking.providerId}`).emit("pass-update", payload);
}

  return res.json({
    message: "Check-in successful",
    totalEntries: booking.passUsage.length
  });
}

export const passCheckOut = async (req) => {
  const res = createServiceRes();
  const { bookingId, passCode } = req.body;

  const booking = await Booking.findById(bookingId);

  if (!booking || !booking.isPass) {
    return res.status(400).json({ message: "Invalid pass booking" });
  }

  if (booking.passCode !== passCode) {
    return res.status(400).json({ message: "Invalid pass code" });
  }

  if (!booking.isCurrentlyParked) {
    return res.status(400).json({ message: "Not checked-in" });
  }

  const lastEntry = booking.passUsage[booking.passUsage.length - 1];

  lastEntry.checkOutTime = new Date();

  booking.isCurrentlyParked = false;

  await booking.save();

// 🔥 SOCKET
if (global.io) {
  const payload = {
    bookingId: booking._id,
    isCurrentlyParked: false,
    totalEntries: booking.passUsage.length,
    lastEntry: booking.passUsage.at(-1),
    type: "checkout"
  };

  global.io.to(`user-${booking.user}`).emit("pass-update", payload);
  global.io.to(`provider-${booking.providerId}`).emit("pass-update", payload);
}

  return res.json({
    message: "Check-out successful"
  });
};

