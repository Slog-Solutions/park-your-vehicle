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
import { deleteBookingChatForBooking } from '../modules/bookingchat/bookingChat.service.js';
import { Reservation } from '../models/Reservation.js';
import { AuditLog } from '../models/AuditLog.js';
import { withLock } from '../services/lockService.js';
import { getCapacity } from '../services/inventoryService.js';
import SystemConfig from '../models/SystemConfig.js';
import { HOLD_WINDOW_MS, PAYMENT_WINDOW_MS } from '../config/timings.js';

const bookingTimers = new Map();
const activeOccupancyStatuses = ['active', 'overdue'];

const getActiveSlotAvailability = async (parkingSpace, vehicleType) => {
  if (!parkingSpace?._id) return null;
  const allowedVehicleTypes = ['twoWheeler', 'fourWheeler', 'heavyWheeler'];
  const normalizedVehicleType = allowedVehicleTypes.includes(vehicleType) ? vehicleType : null;

  const baseAvailable =
    normalizedVehicleType && parkingSpace.availableVehicleSpots?.[normalizedVehicleType] !== undefined
      ? Number(parkingSpace.availableVehicleSpots[normalizedVehicleType])
      : Number(parkingSpace.availableSpots ?? parkingSpace.totalSpots ?? 1);

  const activePayOutCount = await Booking.countDocuments({
    parkingSpace: parkingSpace._id,
    ...(normalizedVehicleType ? { vehicleType: normalizedVehicleType } : {}),
    bookingType: 'walkin',
    paymentMode: 'pay_out',
    status: 'active',
  });

  // Calculate walk-in reserved slots
  let reservedSlots = 0;
  const currentTotalSpots = normalizedVehicleType && parkingSpace.vehicleSpots?.[normalizedVehicleType] !== undefined
    ? Number(parkingSpace.vehicleSpots[normalizedVehicleType])
    : Number(parkingSpace.totalSpots ?? 1);

  if (currentTotalSpots > 1) { // Only reserve if there's more than 1 spot total
    let reservePercent = parkingSpace.walkInReservePercent;
    let minSlots = 1;
    
    if (reservePercent === null || reservePercent === undefined) {
      const config = await SystemConfig.findOne();
      reservePercent = config ? config.globalWalkInReservePercent : 10;
      minSlots = config ? config.globalWalkInReserveMinSlots : 1;
    }
    
    if (reservePercent > 0) {
      reservedSlots = Math.max(minSlots, Math.round(currentTotalSpots * (reservePercent / 100)));
    }
  }

  return Math.max(0, baseAvailable - activePayOutCount - reservedSlots);
};

const calculatePrice = ({
  parking,
  vehicleType,
  durationType,
  startTime,
  endTime,
  passType
}) => {

  // =====================
  // RESOLVE ACTIVE PRICING (base or override)
  // pricingOverrides: [{ type: 'date_range'|'day_of_week', startDateTime, endDateTime, daysOfWeek, pricing }]
  // =====================
  const basePricing = parking.pricing || {};
  let activePricing = { ...basePricing };
  const overrides = parking.pricingOverrides || [];
  const bookingStart = new Date(startTime);
  const startDay = bookingStart.getDay(); // 0=Sun

  for (const override of overrides) {
    let matched = false;
    if (override.type === 'day_of_week' && override.daysOfWeek?.includes(startDay)) matched = true;
    if (override.type === 'date_range' && override.startDateTime && override.endDateTime) {
      const from = new Date(override.startDateTime);
      const to = new Date(override.endDateTime);
      if (bookingStart >= from && bookingStart <= to) matched = true;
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

  const hours = Math.max(
    1,
    Math.ceil((new Date(endTime) - new Date(startTime)) / (1000 * 60 * 60))
  );

  const days = Math.ceil(hours / 24);

  // =====================
  // HOURLY
  // =====================
  if (durationType === "hourly") {
    const slabs = activePricing?.hourly?.[vehicleType]?.slabs;

    if (slabs && slabs.length > 0) {
      let total = 0;

      for (const slab of slabs) {
        if (hours > slab.fromHour) {
          const applicable = Math.min(hours, slab.toHour) - slab.fromHour;

          if (slab.type === "fixed") {
            total += slab.price;
          } else {
            // 'increment' = per-hour within this band
            total += applicable * slab.price;
          }
        }
      }

      if (total > 0) return total;
    }
  }

  // =====================
  // DAY
  // =====================
  if (durationType === "day") {
    const price = activePricing?.day?.[vehicleType];
    if (price) return price * days;
  }

  // =====================
  // PASS
  // =====================
  if (durationType === "pass") {
    const price = activePricing?.pass?.[passType]?.[vehicleType];
    if (price) return price;
  }

  // No pricing configured for this vehicle type / duration type
  return 0;
};
/* -------------------- controllers -------------------- */

export const holdSlot = async (req, res) => {
  try {
    const { parkingSpaceId, vehicleType, startTime, endTime } = req.body;

    console.log(`[holdSlot] ▶ INCOMING body:`, JSON.stringify({ parkingSpaceId, vehicleType, startTime, endTime }));

    if (!parkingSpaceId || !vehicleType || !startTime || !endTime) {
      const missing = { parkingSpaceId: !!parkingSpaceId, vehicleType: !!vehicleType, startTime: !!startTime, endTime: !!endTime };
      console.log(`[holdSlot] ✖ Missing fields:`, missing);
      return res.status(400).json({ message: 'Missing required fields', missing });
    }

    const parsedStart = new Date(startTime);
    const parsedEnd = new Date(endTime);

    console.log(`[holdSlot] ▷ parsedStart=${parsedStart.toISOString()} parsedEnd=${parsedEnd.toISOString()} valid=${!isNaN(parsedStart)} endAfterStart=${parsedEnd > parsedStart}`);

    if (isNaN(parsedStart) || isNaN(parsedEnd) || parsedEnd <= parsedStart) {
      return res.status(400).json({ message: 'Invalid times', startTime, endTime });
    }

    const lockKey = `lock:parking:${parkingSpaceId}:${vehicleType}`;
    console.log(`[holdSlot] 🔐 acquiring lock: ${lockKey}`);

    const reservation = await withLock(lockKey, 5000, async () => {
      const parking = await ParkingSpace.findById(parkingSpaceId);
      if (!parking) throw new Error("Parking space not found");

      let capacity = getCapacity(parking, vehicleType);

      // Walk-in reservation logic for online holdSlot
      if (capacity > 1) { // Only reserve if there's more than 1 spot total for this category
        let reservePercent = parking.walkInReservePercent;
        let minSlots = 1;
        
        if (reservePercent === null || reservePercent === undefined) {
          const config = await SystemConfig.findOne();
          reservePercent = config ? config.globalWalkInReservePercent : 10;
          minSlots = config ? config.globalWalkInReserveMinSlots : 1;
        }
        
        if (reservePercent > 0) {
          const reservedSlots = Math.max(minSlots, Math.round(capacity * (reservePercent / 100)));
          capacity = Math.max(0, capacity - reservedSlots);
        }
      }

      console.log(`[holdSlot] 🅿 parking="${parking.title}" vehicleType=${vehicleType} capacityForOnline=${capacity}`);
      console.log(`[holdSlot]   vehicleSpots=`, JSON.stringify(parking.vehicleSpots));

      const bufferMs = 60 * 1000;
      const searchEnd = new Date(parsedEnd.getTime() + bufferMs);

      const bookingOverlaps = await Booking.countDocuments({
        parkingSpace: parkingSpaceId,
        startTime: { $lt: searchEnd },
        endTime: { $gt: parsedStart },
        status: { $in: ["accepted", "active", "overdue"] },
        // Count paid AND pending-payment bookings. createBooking confirms a
        // reservation into a real (unpaid) booking the instant the hold is
        // consumed — before payment completes. Counting only "paid" left that
        // window invisible to capacity checks, letting a second buyer hold +
        // book + pay the same slot while the first payment was in flight. The
        // 90s auto-cancel cron (cronjob.js) reliably frees anything abandoned.
        paymentStatus: { $in: ["paid", "pending"] }
      });

      const activeReservations = await Reservation.countDocuments({
        parkingSpace: parkingSpaceId,
        startTime: { $lt: searchEnd },
        endTime: { $gt: parsedStart },
        status: { $in: ["held_soft", "held_hard"] },
        expiresAt: { $gt: new Date() }
      });

      console.log(`[holdSlot]   bookingOverlaps=${bookingOverlaps} activeReservations=${activeReservations} capacity=${capacity} → isFull=${bookingOverlaps + activeReservations >= capacity}`);

      if (bookingOverlaps + activeReservations >= capacity) {
        throw new Error("No slots available for the selected time interval");
      }

      const expiresAt = new Date(Date.now() + HOLD_WINDOW_MS);
      const resv = await Reservation.create({
        user: req.user._id,
        parkingSpace: parkingSpaceId,
        vehicleType,
        startTime: parsedStart,
        endTime: parsedEnd,
        status: 'held_soft',
        expiresAt
      });

      console.log(`[holdSlot] ✅ Reservation created: ${resv._id} expires=${resv.expiresAt.toISOString()}`);
      return resv;
    });

    if (global.io) {
      global.io.emit('slot-held', { parkingSpaceId, vehicleType });
    }

    return res.status(200).json({
      success: true,
      reservationId: reservation._id,
      expiresAt: reservation.expiresAt
    });
  } catch (err) {
    if (err.message === "No slots available for the selected time interval" || err.message === "Parking space not found") {
      console.log(`[holdSlot] ✖ 400:`, err.message);
      return res.status(400).json({ success: false, message: err.message });
    }
    if (err.message && err.message.includes("Server busy")) {
      console.log(`[holdSlot] ✖ 409: Server busy (Lock timeout)`);
      return res.status(409).json({ success: false, message: 'Server busy, please try again' });
    }
    console.error('[holdSlot] 💥 unexpected error:', err);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
};

export const releaseSlot = async (req, res) => {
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
    console.error('[releaseSlot] error', err);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
};

export const createBooking = async (req, res) => {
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
      reservationId, // hold produced by holdSlot; consumed atomically below
      bookingType
    } = req.body;

    if (!parkingSpaceId) return res.status(400).json({ message: 'parkingSpaceId required' });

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

    const capacity = getCapacity(parkingSpace, vehicleType);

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
        { new: true }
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

        const overlappingCount = await Booking.countDocuments({
          parkingSpace: parkingSpace._id,
          vehicleType: vehicleType,
          $or: [
            { status: 'overdue' },
            { bookingType: 'walkin', paymentMode: 'pay_out', status: 'active' },
            {
              status: { $in: ['pending', 'accepted', 'confirmed', 'active'] },
              paymentStatus: 'paid',
              startTime: { $lt: searchEnd },
              sessionEndAt: { $gt: parsedStart },
            },
            {
              status: { $in: ['pending', 'accepted', 'confirmed', 'active'] },
              paymentStatus: 'pending',
              createdAt: { $gt: new Date(Date.now() - PAYMENT_WINDOW_MS) },
              startTime: { $lt: searchEnd },
              sessionEndAt: { $gt: parsedStart },
            },
          ],
        });

        const activeReservations = await Reservation.countDocuments({
          parkingSpace: parkingSpace._id,
          startTime: { $lt: searchEnd },
          endTime: { $gt: parsedStart },
          status: { $in: ["held_soft", "held_hard"] },
          expiresAt: { $gt: new Date() },
          user: { $ne: req.user._id } // exclude user's own reservation from count
        });

        if (overlappingCount + activeReservations >= capacity) {
          throw new Error('No slots available for the selected time interval');
        }
      });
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
  const slabs = activePricing?.hourly?.[vehicleType]?.slabs;

  if (!slabs || slabs.length === 0) {
    return res.status(400).json({
      message: `Hourly pricing not available for ${vehicleType}`
    });
  }
}

if (durationType === "day") {
  const price = activePricing?.day?.[vehicleType];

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

    const totalPrice = calculatePrice({
  parking: parkingSpace,
  vehicleType,
  durationType,
  startTime: parsedStart,
  endTime: parsedEnd,
  passType
});

// ✅ Discount
const discountPercent = Number(parkingSpace.discount || 0);

const discountAmount = Math.round(
  (totalPrice * discountPercent) / 100
);

const priceAfterDiscount = totalPrice - discountAmount;

    // Create booking
    const booking = new Booking({
      user: req.user._id,
      parkingSpace: parkingSpaceId,
      startTime: parsedStart,
      endTime: parsedEnd,
  // 🔥 PRICE BREAKDOWN
  basePrice: totalPrice,
  discountPercent,
  discountAmount,
  priceAfterDiscount,
  totalPrice: priceAfterDiscount,

  // 🔥 FLAG
  chargesApplied: false,
      pricePerHour: parkingSpace.pricePerHour,
      pricePerHour,
      vehicleNumber,
      vehicleType,
      vehicleModel,
      contactNumber,
      chassisNumber,
      providerId: parkingSpace.owner,
      status: 'accepted',
      paymentStatus: bookingType === 'fastag' ? 'paid' : 'pending',
      paymentMethod: bookingType === 'fastag' ? 'fastag' : null,
      bookingType: bookingType || "buyer",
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

    try {
      await booking.save();
    } catch (saveErr) {
      // Booking failed to persist — release the hold so the user can retry.
      if (consumedReservation) {
        await Reservation.findByIdAndUpdate(consumedReservation._id, {
          status: 'held_soft',
          expiresAt: new Date(Date.now() + HOLD_WINDOW_MS),
        }).catch(() => {});
      }
      throw saveErr;
    }

    // Link the consumed hold to the booking so any duplicate submit for the
    // same reservation returns this exact booking instead of creating another.
    if (consumedReservation) {
      await Reservation.findByIdAndUpdate(consumedReservation._id, { bookingId: booking._id }).catch(() => {});
    }

await sendNotificationToUser(
  booking,
  "Booking Created",
  "Your parking is booked. Pay now to avoid cancellation."
);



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

    // Audit
    try {
      const bs = new BookedSlot({
        user: req.user._id,
        parkingSpace: parkingSpaceId,
        booking: booking._id,
        startTime: parsedStart,
        endTime: parsedEnd,
      });
      await bs.save();
    } catch (errBs) {
      console.warn('[createBooking] failed to create BookedSlot', errBs);
    }

    // Emit socket
    try {
      if (global.io) {
        const populated = await Booking.findById(booking._id)
          .populate('parkingSpace')
          .populate('user', 'name email');
        global.io.emit('booking-created', { booking: populated });
          if (booking.providerId) {
    global.io.to(`provider-${booking.providerId}`).emit("provider-bookings", {
      booking: populated,
      type: "created"
    });
  }
      }
    } catch (emitErr) {
      console.warn('[createBooking] emit error', emitErr);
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
    if (error.message === 'No slots available for the selected time interval') {
      return res.status(400).json({ message: error.message });
    }
    if (error.message && error.message.includes('Server busy')) {
      console.log(`[createBooking] ✖ 409: Server busy (Lock timeout)`);
      return res.status(409).json({ message: 'Server busy, please try again' });
    }
    console.error('createBooking error', error);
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

const ensureWalkInCustomer = async ({ customerName, mobileNumber }) => {
  const normalizedMobile = String(mobileNumber || '').trim();

  if (normalizedMobile) {
    const byPhone = await ParkFinderSecondUser.findOne({ phone: normalizedMobile });
    if (byPhone) return byPhone;
  }

  const randomPassword = crypto.randomBytes(18).toString('base64url');
  const user = await ParkFinderSecondUser.create({
    name: customerName || 'Walk-in Customer',
    email: buildWalkInEmail(normalizedMobile).toLowerCase(),
    password: randomPassword,
    phone: normalizedMobile || null,
    isVerified: true,
  });
  return user;
};

export const createSellerWalkInBooking = async (req, res) => {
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

    const overlappingStatuses = ['pending', 'accepted', 'confirmed', 'active', 'overdue'];
    const overlappingCount = isPayOut
      ? await Booking.countDocuments({
          parkingSpace: parkingSpace._id,
          vehicleType: vehicleType,
          status: { $in: activeOccupancyStatuses },
        })
      : await Booking.countDocuments({
          parkingSpace: parkingSpace._id,
          vehicleType: vehicleType,
          $or: [
            {
              status: 'overdue',
            },
            {
              bookingType: 'walkin',
              paymentMode: 'pay_out',
              status: 'active',
            },
            {
              status: { $in: overlappingStatuses },
              paymentStatus: "paid",
              startTime: { $lt: parsedEnd },
              sessionEndAt: { $gt: parsedStart },
            },
          ],
        });

    // const totalSpots = Number(parkingSpace.totalSpots ?? 1);
    let totalSpots;

if (vehicleType && parkingSpace.vehicleSpots?.[vehicleType]) {
  totalSpots = parkingSpace.vehicleSpots[vehicleType]; // ✅ vehicle-based
} else {
  totalSpots = Number(parkingSpace.totalSpots ?? 1); // fallback
}

    if (overlappingCount >= totalSpots) {
      return res.status(400).json({ message: 'No slots available for the selected time interval' });
    }

    const customer = await ensureWalkInCustomer({ customerName, mobileNumber });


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

let totalPrice = 0;
let discountPercent = 0;
let discountAmount = 0;
let priceAfterDiscount = 0;

if (!isPayOut) {
  totalPrice = calculatePrice({
    parking: parkingSpace,
    vehicleType,
    durationType,
    startTime: parsedStart,
    endTime: parsedEnd,
    passType,
  });

  discountPercent = Number(parkingSpace.discount || 0);
  discountAmount = Math.round((totalPrice * discountPercent) / 100);
  priceAfterDiscount = totalPrice - discountAmount;
}


    const booking = new Booking({
      user: customer._id,
      parkingSpace: parkingSpace._id,
      startTime: parsedStart,
      endTime: isPayOut ? null : parsedEnd,
      basePrice: totalPrice,
      discountPercent,
      discountAmount,
      priceAfterDiscount,
      totalPrice: priceAfterDiscount,
      chargesApplied: false,
      // pricePerHour,
      vehicleNumber,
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
      generatedOtp = String(Math.floor(100000 + Math.random() * 900000));
      booking.otp = generatedOtp;
      booking.otpProvider = 'local';
      booking.otpPhone = normalizedMobile || null;
      booking.otpExpires = new Date(Date.now() + 10 * 60 * 1000);
      booking.otpVerified = false;
    }

    await booking.save();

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
        console.warn('[createSellerWalkInBooking] OTP SMS failed', smsErr.message);
      }
    }

    try {
      if (!isPayOut) {
        await BookedSlot.create({
          user: customer._id,
          parkingSpace: parkingSpace._id,
          booking: booking._id,
          startTime: parsedStart,
          endTime: parsedEnd,
        });
      }
    } catch (errBs) {
      console.warn('[createSellerWalkInBooking] failed to create BookedSlot', errBs);
    }

    try {
      if (global.io) {
        const populated = await Booking.findById(booking._id).populate('parkingSpace').populate('user', 'name email');
        global.io.emit('booking-created', { booking: populated });
        if (isPayOut) {
          const availableSpots = await getActiveSlotAvailability(parkingSpace, vehicleType);
          global.io.emit('parking-updated', {
            parkingId: parkingSpace._id.toString(),
            availableSpots,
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
      console.warn('[createSellerWalkInBooking] emit error', emitErr);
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
    console.error('createSellerWalkInBooking error', error);
    return res.status(500).json({ message: 'Failed to create walk-in booking', error: error.message });
  }
};

export const sendSellerCheckinOtp = async (req, res) => {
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
  otp = String(Math.floor(100000 + Math.random() * 900000));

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
      console.warn('[sendSellerCheckinOtp] emit error', emitErr);
    }

    return res.status(200).json({
      message: 'Check-in OTP sent to customer mobile',
      bookingId: booking._id,
      otpExpires: booking.otpExpires,
      smsDelivery,
    });
  } catch (err) {
    console.error('sendSellerCheckinOtp error', err);
    return res.status(500).json({ message: 'Failed to send check-in OTP', error: err.message });
  }
};

export const sendSellerCheckoutOtp = async (req, res) => {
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
  otp = String(Math.floor(100000 + Math.random() * 900000));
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
      console.warn('[sendSellerCheckoutOtp] emit error', emitErr);
    }

    return res.status(200).json({
      message: 'Checkout OTP sent to customer mobile',
      bookingId: booking._id,
      otpExpires: booking.secondOtpExpires,
      smsDelivery,
    });
  } catch (err) {
    console.error('sendSellerCheckoutOtp error', err);
    return res.status(500).json({ message: 'Failed to send checkout OTP', error: err.message });
  }
};

export const getSellerCheckoutReadiness = async (req, res) => {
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
    console.error('getSellerCheckoutReadiness error', err);
    return res.status(500).json({ message: 'Failed to check checkout readiness', error: err.message });
  }
};

export const getMyBookings = async (req, res) => {
  try {
    const bookings = await Booking.find({ user: req.user._id })
      .populate('parkingSpace')
      .sort('-createdAt');
    res.json(bookings);
  } catch (err) {
    console.error('getMyBookings error', err);
    res.status(500).json({ message: 'Failed to get bookings', error: err.message });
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

      console.log(`Auto cancelled unpaid booking ${booking._id}`);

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
        console.warn("Socket emit error", err);
      }
    }

  } catch (err) {
    console.error("autoCancelUnpaidBookings error:", err);
  }
};

// run every minute
setInterval(autoCancelUnpaidBookings, 60 * 1000);

// run once when server starts
autoCancelUnpaidBookings();

/**
 * ✅ FIXED: send the correct parking space title + a flattened field
 */
export const getProviderBookings = async (req, res) => {
  try {
    const providerId = req.user._id;
    const { bookingType, date, status, search, sort = 'checkin' } = req.query;

    const page = Number.parseInt(req.query.page, 10);
    const requestedLimit = Number.parseInt(req.query.limit, 10) || 15;
    const limit = Math.min(Math.max(requestedLimit, 1), 100);
    const shouldPaginate = Number.isInteger(page) && page > 0;
    const skip = shouldPaginate ? (page - 1) * limit : 0;

    // Validate inputs
    if (date && !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      return res.status(400).json({ success: false, message: 'Invalid date format. Expected YYYY-MM-DD.' });
    }
    if (date) {
      const dayStart = new Date(`${date}T00:00:00+05:30`);
      if (isNaN(dayStart.getTime())) {
        return res.status(400).json({ success: false, message: 'Invalid date value.' });
      }
    }
    const validStatuses = ['all', 'pending', 'accepted', 'rejected', 'confirmed', 'active', 'overdue', 'completed', 'cancelled'];
    if (status && !validStatuses.includes(status)) {
      return res.status(400).json({ success: false, message: 'Invalid status value.' });
    }
    const validSorts = ['checkin', 'checkout', 'created'];
    if (sort && !validSorts.includes(sort)) {
      return res.status(400).json({ success: false, message: 'Invalid sort parameter.' });
    }

    // find this provider's spaces
    const spaces = await ParkingSpace.find({ owner: providerId }).select('_id');
    if (!spaces.length) {
      return res.status(200).json({
        bookings: [],
        ...(shouldPaginate
          ? {
              pagination: {
                currentPage: page,
                totalPages: 1,
                totalBookings: 0,
                totalRecords: 0,
                limit,
                pageSize: limit,
                hasNextPage: false,
                hasPrevPage: false,
                hasPreviousPage: false,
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

    // Date Filter in Asia/Kolkata (+05:30) timezone
    if (date) {
      const dayStart = new Date(`${date}T00:00:00+05:30`);
      const dayEnd = new Date(`${date}T23:59:59.999+05:30`);
      bookingQuery.startTime = { $gte: dayStart, $lte: dayEnd };
    }

    // Status Filter
    if (status && status !== 'all') {
      bookingQuery.status = status;
    }

    // Search parameter (multi-field)
    if (search) {
      const cleanedSearch = search.replace(/[^a-zA-Z0-9]/g, '');
      const digitSearch = search.replace(/\D/g, '');
      const orConditions = [];

      if (cleanedSearch.length > 0) {
        const spaceInsensitivePattern = cleanedSearch
          .split('')
          .map(char => `${char}\\s*`)
          .join('');
        orConditions.push({
          vehicleNumber: { $regex: spaceInsensitivePattern, $options: 'i' }
        });
      }

      if (digitSearch.length > 0) {
        orConditions.push({
          contactNumber: { $regex: digitSearch }
        });
      }

      if (orConditions.length > 0) {
        bookingQuery.$or = orConditions;
      }
    }

    // Sort mapping
    let sortOption = '-startTime';
    if (sort === 'checkin') {
      sortOption = '-startTime';
    } else if (sort === 'checkout') {
      sortOption = '-endTime';
    } else if (sort === 'created') {
      sortOption = '-createdAt';
    }

    // Dynamic status counts aggregation matching current date and search filters
    const countQuery = { parkingSpace: { $in: spaceIds } };
    if (['buyer', 'walkin'].includes(bookingType)) {
      countQuery.bookingType = bookingType;
    }
    if (date) {
      const dayStart = new Date(`${date}T00:00:00+05:30`);
      const dayEnd = new Date(`${date}T23:59:59.999+05:30`);
      countQuery.startTime = { $gte: dayStart, $lte: dayEnd };
    }
    if (search) {
      const cleanedSearch = search.replace(/[^a-zA-Z0-9]/g, '');
      const digitSearch = search.replace(/\D/g, '');
      const orConditions = [];

      if (cleanedSearch.length > 0) {
        const spaceInsensitivePattern = cleanedSearch
          .split('')
          .map(char => `${char}\\s*`)
          .join('');
        orConditions.push({
          vehicleNumber: { $regex: spaceInsensitivePattern, $options: 'i' }
        });
      }

      if (digitSearch.length > 0) {
        orConditions.push({
          contactNumber: { $regex: digitSearch }
        });
      }

      if (orConditions.length > 0) {
        countQuery.$or = orConditions;
      }
    }

    const countsAggregate = await Booking.aggregate([
      { $match: countQuery },
      { $group: { _id: '$status', count: { $sum: 1 } } }
    ]);

    const statusCounts = {
      all: 0,
      active: 0,
      accepted: 0,
      completed: 0,
      overdue: 0,
      cancelled: 0,
      pending: 0,
      rejected: 0,
      confirmed: 0
    };

    let totalCount = 0;
    countsAggregate.forEach(c => {
      const statusKey = c._id;
      if (statusKey && statusKey in statusCounts) {
        statusCounts[statusKey] = c.count;
      }
      totalCount += c.count;
    });
    statusCounts.all = totalCount;

    const bookingFind = Booking.find(bookingQuery)
      .populate('user', 'name email contactNumber')
      .populate('parkingSpace', 'title address') // << title (NOT name)
      .sort(sortOption)
      .lean();

    if (shouldPaginate) {
      bookingFind.skip(skip).limit(limit);
    }

    const [bookings, totalBookings] = await Promise.all([
      bookingFind,
      Booking.countDocuments(bookingQuery),
    ]);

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
              totalRecords: totalBookings,
              limit,
              pageSize: limit,
              hasNextPage: page < Math.ceil(totalBookings / limit),
              hasPrevPage: page > 1,
              hasPreviousPage: page > 1,
            },
          }
        : {}),
    });
  } catch (err) {
    console.error('getProviderBookings error', err);
    res.status(500).json({ message: 'Failed to fetch provider bookings', error: err.message });
  }
};

export const updateBookingStatus = async (req, res) => {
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

    const previousStatus = booking.status;
    booking.status = status;
    if (status === 'accepted') booking.providerId = req.user._id;
    if (status === 'completed') {
      booking.completedAt = new Date();
      if (!booking.endedAt) booking.endedAt = booking.completedAt;
      if (!booking.endTime) booking.endTime = booking.sessionEndAt ?? booking.completedAt;
      if (booking.parkingSpace) {
        try {
          //  await releaseParkingSpot(booking.parkingSpace, booking);
          console.log('release logic will come here');
        } catch (e) {
          console.warn('release failed on manual complete', e);
        }
      }
    }

    if (status === 'cancelled') {
      booking.cancelledAt = new Date();
      booking.cancelledBy = req.user._id;
      if (cancelReason) {
        booking.cancelReason = cancelReason;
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
          console.log('[updateBookingStatus] slot freed successfully');
        }
      } catch (err) {
        console.warn("Slot update warning on cancellation:", err);
      }
    }

    await booking.save();
    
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
      console.warn("Failed to create AuditLog", auditErr);
    }

    if (['completed', 'cancelled'].includes(status)) {
      await deleteBookingChatForBooking({ bookingId: booking._id, io: global.io });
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
      console.warn('[updateBookingStatus] emit error', emitErr);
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

          console.log(`[FCM] Sent '${status}' notification to user ${userId}`);
        } else {
          console.warn(`[FCM] No tokens found for user ${userId}`);
        }
      }
    } catch (notifErr) {
      console.error('[updateBookingStatus] Notification error', notifErr);
    }

    const freshBooking = await Booking.findById(booking._id)
      .populate('parkingSpace')
      .populate('user', 'name email');

    res.status(200).json({
      message: 'Booking status updated successfully',
      booking: freshBooking,
    });
  } catch (error) {
    console.error('updateBookingStatus error', error);
    res
      .status(500)
      .json({ message: 'Failed to update booking status', error: error.message });
  }
};

export const getBookingById = async (req, res) => {
  try {
    const booking = await Booking.findById(req.params.id).populate('parkingSpace').populate('user', 'name email');
    if (!booking) return res.status(404).json({ message: 'Booking not found' });

    const parkingSpace = await ParkingSpace.findById(booking.parkingSpace);
    const isOwner =
      parkingSpace && parkingSpace.owner && parkingSpace.owner.toString() === req.user._id.toString();
    const isBuyer = booking.user && booking.user.toString() === req.user._id.toString();
    // if (!isBuyer) return res.status(403).json({ message: 'Not authorized' });

    const bookingData = booking.toObject();
    if (isOwner && !isBuyer) {
      delete bookingData.secondOtp;
      delete bookingData.secondOtpExpires;
    }

    res.json(bookingData);
  } catch (err) {
    console.error('getBookingById error', err);
    res.status(500).json({ message: 'Failed to get booking', error: err.message });
  }
};


export const deleteById = async (req, res) => {
  try {
    const { bookingId } = req.params;
    const requesterId = req.user._id;

    // ✅ validate id
    if (!mongoose.Types.ObjectId.isValid(bookingId)) {
      return res.status(400).json({ message: "Invalid booking id" });
    }

    const booking = await Booking.findById(bookingId);

    if (!booking) {
      return res.status(404).json({ message: "Booking not found" });
    }

    // ✅ authorization
    if (!booking.user || booking.user.toString() !== requesterId.toString()) {
      return res.status(403).json({ message: "Not authorized" });
    }

    // ✅ prevent invalid states
    if (["completed", "active", "overdue", "cancelled"].includes(booking.status)) {
      return res.status(400).json({
        message: `Cannot cancel booking in status '${booking.status}'`,
      });
    }

    // ✅ prevent double refund
    if (booking.paymentStatus === "refunded") {
      return res.status(400).json({
        message: "Already refunded",
      });
    }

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

    // 🎯 refund %
    const computeRefundPercent = (hrs) => {
      if (hrs <= 24) return 40;
      if (hrs <= 72) return 60;
      return 85;
    };

    const refundPercent = computeRefundPercent(hoursUntilStart);

    // 💰 get paid amount
    let paidAmount = Number(booking.totalPrice || 0);

    if (paidAmount <= 30) {
      return res.status(400).json({
        message: "Refund not allowed ≤ ₹30",
      });
    }

    // 💰 calculate refund
    let refundAmount = (paidAmount * refundPercent) / 100;

    // deduct Razorpay fee
    refundAmount = Math.max(0, refundAmount - 10);

    // Attempt the Razorpay refund, but NEVER let its failure abort the cancel.
    // Decoupling: a transient Razorpay error must not leave the user with an
    // un-cancelled booking and a stuck button. If the refund fails, we still
    // cancel + free the slot and mark the refund 'pending' for follow-up
    // (surfaced in the admin refund panel), returning 200 so the user isn't
    // blocked. The retained slot cannot be double-booked once cancelled.
    let razorpayRefund = null;
    let refundError = null;

    try {
      if (
        booking.paymentMethod === "razorpay" &&
        booking.paymentStatus === "paid" &&
        booking.paymentId &&
        refundAmount > 0
      ) {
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

        razorpayRefund = response.data;
      }
    } catch (err) {
      refundError = err?.response?.data || err.message;
      console.error("❌ REFUND ERROR (cancel still proceeds, refund marked pending):", refundError);
    }

    // ✅ Cancel the booking REGARDLESS of refund outcome.
    booking.status = "cancelled";
    booking.cancelledAt = new Date();
    booking.cancelledBy = requesterId;

    const refundInitiated = booking.paymentMethod === "razorpay" && booking.paymentStatus === "paid" && refundAmount > 0;
    booking.refund = {
      percent: refundPercent,
      amount: refundAmount,
      razorpayRefundId: razorpayRefund?.id || null,
      status: razorpayRefund
        ? (razorpayRefund.status === "processed" ? "processed" : "pending")
        : (refundInitiated ? "pending" : "not_applicable"),
      processedAt: razorpayRefund ? new Date() : null,
      refundedBy: requesterId,
      reason: "user_cancellation",
      message: refundError
        ? "Booking cancelled. Your refund is being processed and will reflect within 2-3 working days."
        : null,
    };

    if (razorpayRefund && razorpayRefund.status === "processed") {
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
      console.warn("Slot update warning:", err);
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
      console.error("Notification error:", err);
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
    console.error("deleteById error:", err);

    return res.status(500).json({
      success: false,
      message: "Failed to cancel booking",
      error: err.message,
    });
  }
};

export const generateOTP = async (req, res) => {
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
    console.log("[generateOTP] phone resolved", {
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
        otp = Math.floor(100000 + Math.random() * 900000).toString();
        booking.secondOtp = otp;
        booking.secondOtpExpires = expiresAt;
        await booking.save();
      }
      booking.secondOtpPhone = normalizePhoneNumber(targetPhone) || null;
      await booking.save();

      const smsDelivery = await sendBookingOtpSms({
        to: targetPhone,
        otp,
      });
      console.log("[generateOTP] checkout otp sms result", {
        bookingId: booking._id.toString(),
        sent: Boolean(smsDelivery),
      });

      try {
        if (global.io) {
          const populated = await Booking.findById(booking._id)
            .populate('parkingSpace')
            .populate('user', 'name email');

          global.io.emit('booking-updated', { booking: populated });
        }
      } catch (e) {
        console.warn('generateOTP emit', e);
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
        otp = Math.floor(100000 + Math.random() * 900000).toString();
        booking.otp = otp;
        booking.otpExpires = expiresAt;
        booking.otpVerified = false;
        await booking.save();
      }
      booking.otpPhone = normalizePhoneNumber(targetPhone) || null;
      await booking.save();

      const smsDelivery = await sendBookingOtpSms({
        to: targetPhone,
        otp,
      });
      console.log("[generateOTP] checkin otp sms result", {
        bookingId: booking._id.toString(),
        sent: Boolean(smsDelivery),
      });

      try {
        if (global.io) {
          const populated = await Booking.findById(booking._id)
            .populate('parkingSpace')
            .populate('user', 'name email');

          global.io.emit('booking-updated', { booking: populated });
        }
      } catch (e) {
        console.warn('generateOTP emit', e);
      }

      return res.status(200).json({
        otp,
        expiresAt: booking.otpExpires,
        bookingId: booking._id,
        type: 'primary'
      });
    }

  } catch (err) {
    console.error('generateOTP error', err);
    return res.status(500).json({
      message: 'Failed to generate OTP',
      error: err.message
    });
  }
};

export const decrementParkingAvailable = async (parkingId) => {
  if (!parkingId) return null;
  const updated = await ParkingSpace.findOneAndUpdate(
    { _id: parkingId, $expr: { $gt: ['$availableSpots', 0] } },
    { $inc: { availableSpots: -1 } },
    { new: true }
  );
  if (updated && global.io) {
    try {
      global.io.emit('parking-updated', { parkingId: updated._id.toString(), availableSpots: updated.availableSpots });
    } catch (e) {
      console.warn('socket emit error (parking-updated)', e);
    }
  }
  return updated;
};

export const verifyOTP = async (req, res) => {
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

if (booking.otp.toString().trim() !== otp) {
  return res.status(400).json({ message: "Invalid OTP" });
}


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

      try {
  // if (booking.paymentMethod !== "cash") {
  //   await decrementParkingAvailable(booking.parkingSpace);
  // } 

} catch (e) {
        console.warn('decrementParkingAvailable failed', e);
      }

      await booking.save();

      // schedule to mark overdue later (best-effort)
      const msUntilEnd = booking.sessionEndAt.getTime() - Date.now();
      if (msUntilEnd > 0) {
        if (bookingTimers.has(booking._id.toString())) {
          clearTimeout(bookingTimers.get(booking._id.toString()));
          bookingTimers.delete(booking._id.toString());
        }
        // const t = setTimeout(() => cleanupOverdueBookings().catch(console.error), msUntilEnd);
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
        console.warn('[verifyOTP] emit error', emitErr);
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
        console.warn('[verifyOTP-complete] emit error', emitErr);
      }

      const populated = await Booking.findById(booking._id).populate('parkingSpace').populate('user', 'name email');
      return res.status(200).json({ message: 'OTP verified — booking completed', booking: populated });
    }

    return res.status(400).json({ message: 'Booking must be accepted, confirmed or active to verify OTP' });
  } catch (err) {
    console.error('verifyOTP error:', err);
    return res.status(500).json({ message: 'Failed to verify OTP', error: err.message });
  }
};

export const verifySecondOtp = async (req, res) => {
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

if (booking.secondOtp.toString().trim() !== otp) {
  return res.status(400).json({ message: "Invalid OTP" });
}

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
      console.warn('Failed to clear booking timer after completion', e);
    }

    // if (booking.parkingSpace) await releaseParkingSpot(booking.parkingSpace, booking);

    try {
      if (global.io) {
        const populated = await Booking.findById(booking._id).populate('parkingSpace').populate('user', 'name email');
        global.io.emit('booking-updated', { booking: populated });
        if (booking.user) global.io.to(booking.user.toString()).emit('booking-completed', { bookingId: booking._id.toString() });
      }
    } catch (emitErr) {
      console.warn('verifySecondOtp emit/release error', emitErr);
    }

    const populated = await Booking.findById(booking._id).populate('parkingSpace').populate('user', 'name email');
    return res.status(200).json({ message: 'Second OTP verified and booking completed', booking: populated });
  } catch (err) {
    console.error('verifySecondOtp error:', err);
    return res.status(500).json({ message: 'Failed to verify second OTP', error: err.message });
  }
};

export const extendBooking = async (req, res) => {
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

      const capacity = getCapacity(parking, booking.vehicleType);
      const bufferMs = 60 * 1000;
      const searchEnd = new Date(newEnd.getTime() + bufferMs);

      // Check overlaps for the newly added time window
      const overlappingCount = await Booking.countDocuments({
        _id: { $ne: booking._id },
        parkingSpace: booking.parkingSpace,
        vehicleType: booking.vehicleType,
        $or: [
          { status: 'overdue' },
          { bookingType: 'walkin', paymentMode: 'pay_out', status: 'active' },
          {
            status: { $in: ['pending', 'accepted', 'confirmed', 'active'] },
            paymentStatus: { $in: ['pending', 'paid'] },
            startTime: { $lt: searchEnd },
            sessionEndAt: { $gt: currentEnd },
          },
        ],
      });

      const activeReservations = await Reservation.countDocuments({
        parkingSpace: booking.parkingSpace,
        startTime: { $lt: searchEnd },
        endTime: { $gt: currentEnd },
        status: { $in: ["held_soft", "held_hard"] },
        expiresAt: { $gt: new Date() }
      });

      if (overlappingCount + activeReservations >= capacity) {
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
        console.warn('[extendBooking] emit error', emitErr);
      }
    });

    const freshBooking = await Booking.findById(bookingId);
    return res.status(200).json(freshBooking);
  } catch (error) {
    if (error.message === 'Booking not found') return res.status(404).json({ message: error.message });
    if (error.message === 'No slots available to extend for the requested time') return res.status(400).json({ message: error.message });
    console.error('extendBooking error', error);
    return res.status(500).json({ message: 'Server error', error: error.message });
  }
};

export const getMyAllPasses = async (req, res) => {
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
    res.status(500).json({ message: err.message });
  }
};

export const getMyPassDetails = async (req, res) => {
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
    res.status(500).json({ message: err.message });
  }
};

export const getProviderPassBookings = async (req, res) => {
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
    res.status(500).json({ message: err.message });
  }
};

export const getPassHistory = async (req, res) => {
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
    res.status(500).json({ message: err.message });
  }
};

export const passCheckin = async (req, res) => {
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

  res.json({
    message: "Check-in successful",
    totalEntries: booking.passUsage.length
  });
}

export const passCheckOut = async (req, res) => {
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

  res.json({
    message: "Check-out successful"
  });
};

