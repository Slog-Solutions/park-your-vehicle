import { generateSecureOtp, timingSafeMatch } from '../utils/cryptoHelper.js';
// backend/services/partner.service.js
import crypto from 'crypto';
import Razorpay from 'razorpay';
import axios from 'axios';
import Booking from '../models/Booking.js';
import BookedSlot from '../models/BookedSlot.js';
import PartnerClient from '../models/PartnerClient.js';
import { calculateCancellationBreakdown, calculateBookingBreakdown } from './revenue.service.js';
import ParkingSpace from '../models/ParkingSpace.js';
import User from '../models/User.js';
import PartnerIdempotency from '../models/PartnerIdempotency.js';
import PartnerWebhookSubscription from '../models/PartnerWebhookSubscription.js';
import { getAvailability, findVehicleOverlap } from './availabilityService.js';
import { withLock } from './lockService.js';
import { applyRefundToBooking } from '../helpers/applyRefund.helper.js';
import { logger } from '../utils/logger.js';

const RAZORPAY_KEY_ID = process.env.RAZORPAY_KEY_ID || '';
const RAZORPAY_KEY_SECRET = process.env.RAZORPAY_KEY_SECRET || '';
const razorpay =
  RAZORPAY_KEY_ID && RAZORPAY_KEY_SECRET
    ? new Razorpay({ key_id: RAZORPAY_KEY_ID, key_secret: RAZORPAY_KEY_SECRET })
    : null;

const hash = (value) =>
  crypto
    .createHash('sha256')
    .update(typeof value === 'string' ? value : JSON.stringify(value))
    .digest('hex');

const toNum = (v, d = 0) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : d;
};

/**
 * Normalize vehicle number: trim, uppercase, remove internal spaces.
 * Ensures consistent comparison for the vehicle-overlap validator.
 */
const normalizeVehicleNumber = (vehicleNumber) => {
  return String(vehicleNumber || '').trim().toUpperCase().replace(/\s+/g, '');
};

const normalizePhotoUrl = ({ protocol, host }, value) => {
  if (!value) return value;
  if (
    String(value).startsWith('http://') ||
    String(value).startsWith('https://')
  )
    return value;
  if (String(value).startsWith('/')) return `${protocol}://${host}${value}`;
  return `${protocol}://${host}/uploads/${value}`;
};

const computeBookedCount = async (parkingId, start, end) => {
  if (!start || !end) return 0;
  const avail = await getAvailability(parkingId, { start, end });
  return avail ? avail.occupied : 0;
};

const computePrice = (parkingSpace, start, end) => {
  const startTs = new Date(start).getTime();
  const endTs = new Date(end).getTime();
  const hours = Math.max(1, Math.ceil((endTs - startTs) / (1000 * 60 * 60)));
  const base = Number(
    parkingSpace.priceParking ?? parkingSpace.pricePerHour ?? 0
  );
  const discount = Number(parkingSpace.discount ?? 0);
  const discountedPerHour = Number((base * (1 - discount / 100)).toFixed(2));
  const amount = Number((discountedPerHour * hours).toFixed(2));
  return { hours, perHour: discountedPerHour, amount };
};

const ensurePartnerCustomer = async (partnerCode, customer = {}) => {
  const customerEmail =
    customer.email ||
    `${partnerCode}-${customer.externalCustomerId || Date.now()}@partner.local`;
  let user = await User.findOne({ email: customerEmail.toLowerCase() });
  if (user) return user;

  const randomPassword = crypto.randomBytes(18).toString('base64url');
  user = await User.create({
    name: customer.name || 'Partner Customer',
    email: customerEmail.toLowerCase(),
    password: randomPassword,
    phone: customer.phone || null,
    isVerified: true,
  });
  return user;
};

const runWithIdempotency = async ({
  partnerClientId,
  route,
  key,
  requestBody,
  execute,
}) => {
  const requestHash = hash(requestBody || {});
  const existing = await PartnerIdempotency.findOne({
    partnerClient: partnerClientId,
    route,
    key,
  }).lean();

  if (existing) {
    if (existing.requestHash !== requestHash) {
      return {
        replay: false,
        statusCode: 409,
        body: { message: 'Idempotency key reused with different payload' },
      };
    }
    return {
      replay: true,
      statusCode: existing.statusCode,
      body: existing.responseBody,
    };
  }

  const result = await execute();
  const safeBody = JSON.parse(JSON.stringify(result.body || {}));

  try {
    await PartnerIdempotency.create({
      partnerClient: partnerClientId,
      route,
      key,
      requestHash,
      statusCode: result.statusCode || 200,
      responseBody: safeBody,
      resourceId: result.resourceId || null,
    });
  } catch (e) {
    if (e?.code !== 11000) throw e;
  }

  return {
    replay: false,
    statusCode: result.statusCode || 200,
    body: safeBody,
  };
};

const emitPartnerWebhook = async (partnerClient, event, payload) => {
  try {
    const subs = await PartnerWebhookSubscription.find({
      partnerClient,
      isActive: true,
      $or: [{ events: event }, { events: '*' }],
    }).lean();

    for (const sub of subs) {
      const body = { event, time: new Date().toISOString(), data: payload };
      const raw = JSON.stringify(body);
      const secret =
        sub.secretOverride || payload?.webhookSigningSecret || '';
      const signature = secret
        ? crypto.createHmac('sha256', secret).update(raw).digest('hex')
        : '';

      axios
        .post(sub.url, body, {
          timeout: 8000,
          headers: {
            'Content-Type': 'application/json',
            'x-partner-event': event,
            'x-partner-signature': signature,
          },
        })
        .catch((err) =>
          logger.warn('[partner webhook delivery failed]', sub.url, err.message)
        );
    }
  } catch (error) {
    logger.error('[emitPartnerWebhook] error', error);
  }
};

const serializeBooking = (b) => ({
  id: b._id,
  status: b.status,
  paymentStatus: b.paymentStatus,
  startTime: b.startTime,
  endTime: b.endTime,
  totalPrice: b.totalPrice,
  pricePerHour: b.pricePerHour,
  vehicleNumber: b.vehicleNumber || null,
  vehicleType: b.vehicleType || null,
  vehicleModel: b.vehicleModel || null,
  parkingSpace: b.parkingSpace,
  user: b.user,
  refund: b.refund || { percent: 0, amount: 0 },
  partner: b.partner || null,
  createdAt: b.createdAt,
  updatedAt: b.updatedAt,
});

/**
 * 1. Return partner health check status
 */
export const partnerHealth = async ({ partner }) => {
  return {
    ok: true,
    partner: partner?.code || null,
    time: new Date().toISOString(),
    service: 'partner-v1',
  };
};

/**
 * 2. List parking spaces near lat/lng
 */
export const getPartnerParkingSpaces = async ({ query, protocol, host }) => {
  const {
    lat,
    lng,
    radius,
    startTime,
    endTime,
    onlyAvailable = 'true',
  } = query;
  const dbQuery = { isDeleted: { $ne: true } };

  if (lat && lng) {
    const maxDistance = radius ? Number(radius) : 5000;
    dbQuery.location = {
      $near: {
        $geometry: { type: 'Point', coordinates: [Number(lng), Number(lat)] },
        $maxDistance: maxDistance,
      },
    };
  }

  const items = await ParkingSpace.find(dbQuery)
    .populate('owner', 'name')
    .lean();
  const parsedStart = startTime ? new Date(startTime) : null;
  const parsedEnd = endTime ? new Date(endTime) : null;

  const hasWindow = parsedStart && parsedEnd && parsedEnd > parsedStart;
  const out = [];
  for (const p of items) {
    const totalSpots = toNum(p.totalSpots, 1);
    const avail = await getAvailability(p, {
      start: hasWindow ? parsedStart : undefined,
      end: hasWindow ? parsedEnd : undefined,
    });
    const availableSpots = avail ? avail.availableForWalkIn : totalSpots;
    if (onlyAvailable === 'true' && availableSpots <= 0) continue;

    out.push({
      id: p._id,
      title: p.title,
      description: p.description || '',
      location: p.location,
      address: p.address || {},
      totalSpots,
      availableSpots,
      pricePerHour: p.pricePerHour,
      priceParking: p.priceParking,
      discount: p.discount || 0,
      status: p.status,
      isOnline: !!p.isOnline,
      amenities: p.amenities || [],
      photos: Array.isArray(p.photos)
        ? p.photos.map((ph) => normalizePhotoUrl({ protocol, host }, ph))
        : [],
      owner: p.owner,
    });
  }

  return { spaces: out };
};

/**
 * 3. Get space details & live availability
 */
export const getPartnerParkingSpaceById = async ({
  spaceId,
  protocol,
  host,
}) => {
  const space = await ParkingSpace.findById(spaceId)
    .populate('owner', 'name email')
    .lean();
  if (!space || space.isDeleted) {
    const error = new Error('Parking space not found');
    error.status = 404;
    throw error;
  }

  const avail = await getAvailability(space, {});

  return {
    id: space._id,
    title: space.title,
    description: space.description || '',
    location: space.location,
    address: space.address || {},
    totalSpots: toNum(space.totalSpots, 1),
    availableSpots: avail ? avail.availableForWalkIn : toNum(space.totalSpots, 1),
    pricePerHour: space.pricePerHour,
    priceParking: space.priceParking,
    discount: space.discount || 0,
    status: space.status,
    isOnline: !!space.isOnline,
    amenities: space.amenities || [],
    photos: Array.isArray(space.photos)
      ? space.photos.map((ph) => normalizePhotoUrl({ protocol, host }, ph))
      : [],
    owner: space.owner,
  };
};

/**
 * 4. Check space availability for time interval
 */
export const getPartnerParkingAvailability = async ({
  spaceId,
  startTime,
  endTime,
}) => {
  const space = await ParkingSpace.findById(spaceId).lean();
  if (!space || space.isDeleted) {
    const error = new Error('Parking space not found');
    error.status = 404;
    throw error;
  }

  const totalSpots = toNum(space.totalSpots, 1);
  if (!startTime || !endTime) {
    const avail = await getAvailability(space, {});
    return {
      spaceId,
      totalSpots,
      availableSpots: avail ? avail.availableForWalkIn : totalSpots,
      window: null,
    };
  }

  const start = new Date(startTime);
  const end = new Date(endTime);
  if (isNaN(start) || isNaN(end) || end <= start) {
    const error = new Error('Invalid startTime/endTime');
    error.status = 400;
    throw error;
  }

  const booked = await computeBookedCount(space._id, start, end);
  return {
    spaceId,
    totalSpots,
    bookedSpots: booked,
    availableSpots: Math.max(0, totalSpots - booked),
    window: { startTime: start, endTime: end },
  };
};

/**
 * 5. Compute price quote for time window
 */
export const quotePartnerBooking = async ({
  parkingSpaceId,
  startTime,
  endTime,
}) => {
  if (!parkingSpaceId || !startTime || !endTime) {
    const error = new Error(
      'parkingSpaceId, startTime, endTime are required'
    );
    error.status = 400;
    throw error;
  }

  const space = await ParkingSpace.findById(parkingSpaceId).lean();
  if (!space || space.isDeleted) {
    const error = new Error('Parking space not found');
    error.status = 404;
    throw error;
  }

  const start = new Date(startTime);
  const end = new Date(endTime);
  if (isNaN(start) || isNaN(end) || end <= start) {
    const error = new Error('Invalid startTime/endTime');
    error.status = 400;
    throw error;
  }

  const totalSpots = toNum(space.totalSpots, 1);
  const overlapping = await computeBookedCount(space._id, start, end);
  const availableSpots = Math.max(0, totalSpots - overlapping);

  const price = computePrice(space, start, end);
  return {
    canBook: availableSpots > 0,
    parkingSpaceId,
    totalSpots,
    availableSpots,
    bookedSpots: overlapping,
    quote: {
      hours: price.hours,
      pricePerHour: price.perHour,
      amount: price.amount,
      currency: 'INR',
    },
  };
};

/**
 * 6. Create partner booking (with idempotency)
 */
export const createPartnerBooking = async ({
  partner,
  idempotencyKey,
  body,
}) => {
  if (!idempotencyKey) {
    const error = new Error('Idempotency-Key header is required');
    error.status = 400;
    throw error;
  }

  const wrapped = await runWithIdempotency({
    partnerClientId: partner.id,
    route: 'partner.booking.create',
    key: String(idempotencyKey),
    requestBody: body,
    execute: async () => {
      const {
        parkingSpaceId,
        startTime,
        endTime,
        vehicleNumber,
        vehicleType,
        vehicleModel,
        contactNumber,
        chassisNumber,
        customer,
        vendorBookingRef,
      } = body;

      if (!parkingSpaceId || !startTime || !endTime || !customer) {
        return {
          statusCode: 400,
          body: {
            message:
              'parkingSpaceId, startTime, endTime, customer are required',
          },
        };
      }

      const parkingSpace = await ParkingSpace.findById(parkingSpaceId);
      if (!parkingSpace || parkingSpace.isDeleted) {
        return {
          statusCode: 404,
          body: { message: 'Parking space not found' },
        };
      }

      const parsedStart = new Date(startTime);
      const parsedEnd = new Date(endTime);
      if (
        isNaN(parsedStart) ||
        isNaN(parsedEnd) ||
        parsedEnd <= parsedStart
      ) {
        return {
          statusCode: 400,
          body: { message: 'Invalid startTime/endTime' },
        };
      }

      const totalSpots = toNum(parkingSpace.totalSpots, 1);
      const overlappingCount = await computeBookedCount(
        parkingSpace._id,
        parsedStart,
        parsedEnd
      );
      if (overlappingCount >= totalSpots) {
        return {
          statusCode: 400,
          body: {
            message: 'No slots available for selected time interval',
            totalSpots,
            overlappingCount,
          },
        };
      }

      const user = await ensurePartnerCustomer(partner.code, customer);

      // ── Compute full price breakdown at partner booking creation ───────────────────
      const breakdown = await calculateBookingBreakdown({
        parkingSpaceId: parkingSpace._id,
        vendorId: parkingSpace.owner || null,
        vehicleType: vehicleType || 'car',
        durationType: 'hourly', // Partner bookings are hourly by default
        startTime: parsedStart,
        endTime: parsedEnd,
        passType: null,
        coupon: null,
        isOverdue: false,
      });

      // ── Vehicle overlap validation ───────────────────────────────────────────
      // Enforce: one vehicle number can only have one active/overlapping booking
      // at a time (across any parking space). Use a per-vehicle lock to prevent
      // race conditions.
      const normalizedVehicleNumber = normalizeVehicleNumber(vehicleNumber);
      if (normalizedVehicleNumber) {
        const vehicleLockKey = `lock:vehicle:${normalizedVehicleNumber}`;
        try {
          await withLock(vehicleLockKey, 5000, async () => {
            const conflict = await findVehicleOverlap(normalizedVehicleNumber, {
              start: parsedStart,
              end: parsedEnd,
            });
            if (conflict) {
              throw new Error(
                `Vehicle ${normalizedVehicleNumber} already has an active booking ` +
                `(${conflict._id}) for an overlapping time window`
              );
            }
          });
        } catch (vehicleErr) {
          return {
            statusCode: 409,
            body: {
              message: vehicleErr.message || 'Vehicle booking conflict',
            },
          };
        }
      }

      const booking = await Booking.create({
        user: user._id,
        parkingSpace: parkingSpace._id,
        providerId: parkingSpace.owner,
        startTime: parsedStart,
        endTime: parsedEnd,
        // Persist full price breakdown (was hardcoded totalPrice: 0 before)
        basePrice: breakdown.baseRate,
        discountPercent: breakdown.discountPercent || 0,
        discountAmount: breakdown.discountAmount,
        priceAfterDiscount: breakdown.parkingRevenue,
        convenienceFee: breakdown.convenienceFee,
        handlingFee: breakdown.handlingFee,
        totalPrice: breakdown.customerPaid,
        financialBreakdown: breakdown,
        chargesApplied: true,
        pricePerHour: breakdown.baseRate / Math.max(1, (parsedEnd - parsedStart) / (1000 * 60 * 60)),
        vehicleNumber: normalizedVehicleNumber,
        vehicleType: vehicleType || 'car',
        durationType: 'hourly',
        vehicleModel,
        contactNumber: contactNumber || customer.phone || null,
        chassisNumber,
        status: 'accepted',
        paymentStatus: 'pending',
        partner: {
          partnerClient: partner.id,
          partnerCode: partner.code,
          vendorBookingRef: vendorBookingRef || null,
          idempotencyKey: String(idempotencyKey),
        },
      });

      await BookedSlot.create({
        user: user._id,
        parkingSpace: parkingSpace._id,
        booking: booking._id,
        startTime: parsedStart,
        endTime: parsedEnd,
      });

      const full = await Booking.findById(booking._id)
        .populate('parkingSpace')
        .populate('user', 'name email phone');

      emitPartnerWebhook(partner.id, 'booking.created', {
        bookingId: booking._id.toString(),
        partnerCode: partner.code,
        vendorBookingRef: vendorBookingRef || null,
        webhookSigningSecret: partner.model.webhookSigningSecret,
        booking: serializeBooking(full),
      }).catch(() => {});

      return {
        statusCode: 201,
        resourceId: booking._id.toString(),
        body: {
          message: 'Booking created',
          booking: serializeBooking(full),
          quote: { amount: price.amount, currency: 'INR' },
        },
      };
    },
  });

  return wrapped;
};

/**
 * 7. List bookings belonging to partner
 */
export const listPartnerBookings = async ({ partnerId, query }) => {
  const {
    status,
    vendorBookingRef,
    startDate,
    endDate,
    page = 1,
    limit = 20,
  } = query;
  const dbQuery = { 'partner.partnerClient': partnerId };

  if (status) dbQuery.status = String(status);
  if (vendorBookingRef)
    dbQuery['partner.vendorBookingRef'] = String(vendorBookingRef);
  if (startDate || endDate) {
    dbQuery.createdAt = {};
    if (startDate) dbQuery.createdAt.$gte = new Date(startDate);
    if (endDate) dbQuery.createdAt.$lte = new Date(endDate);
  }

  const pg = Math.max(1, Number(page) || 1);
  const lim = Math.min(100, Math.max(1, Number(limit) || 20));

  const [total, bookings] = await Promise.all([
    Booking.countDocuments(dbQuery),
    Booking.find(dbQuery)
      .populate('parkingSpace')
      .populate('user', 'name email phone')
      .sort('-createdAt')
      .skip((pg - 1) * lim)
      .limit(lim),
  ]);

  return {
    page: pg,
    limit: lim,
    total,
    bookings: bookings.map(serializeBooking),
  };
};

/**
 * 8. Get booking details by ID
 */
export const getPartnerBookingById = async ({ partnerId, bookingId }) => {
  const booking = await Booking.findOne({
    _id: bookingId,
    'partner.partnerClient': partnerId,
  })
    .populate('parkingSpace')
    .populate('user', 'name email phone');

  if (!booking) {
    const error = new Error('Booking not found');
    error.status = 404;
    throw error;
  }

  return { booking: serializeBooking(booking) };
};

/**
 * 9. Cancel partner booking & calculate refund
 */
export const cancelPartnerBooking = async ({ partner, bookingId }) => {
  // Atomic state transition to prevent race condition double refunds (Issue 4)
  const claimed = await Booking.findOneAndUpdate(
    {
      _id: bookingId,
      'partner.partnerClient': partner.id,
      status: { $nin: ['completed', 'active', 'overdue', 'cancelled', 'cancellation_pending'] },
      paymentStatus: { $ne: 'refunded' },
    },
    {
      $set: { status: 'cancellation_pending' },
    },
    { new: true }
  );

  if (!claimed) {
    const existing = await Booking.findOne({ _id: bookingId, 'partner.partnerClient': partner.id });
    if (!existing) {
      const error = new Error('Booking not found');
      error.status = 404;
      throw error;
    }
    const error = new Error(
      `Cannot cancel booking in status '${existing.status}' or refund already in progress`
    );
    error.status = 400;
    throw error;
  }

  const booking = claimed;

  let hoursUntilStart = Infinity;
  if (booking.startTime) {
    const startTs = new Date(booking.startTime).getTime();
    if (!isNaN(startTs))
      hoursUntilStart = (startTs - Date.now()) / (1000 * 60 * 60);
  }
  // We no longer block cancellation within 1 hour here; the revenue config handles retention tiers.
  const cancelBreakdown = await calculateCancellationBreakdown({
    booking,
    cancelledByRole: 'system',
    cancelReason: 'system' // or partner_cancellation
  });

  const refundPercent = cancelBreakdown.refundPercent;
  const refundAmount = cancelBreakdown.refundAmount;

  booking.cancelReason = 'system';
  booking.status = 'cancelled';
  booking.cancelledAt = new Date();

  // Previously this only recorded the amount that *should* have been
  // refunded and never actually called Razorpay — money never moved.
  let razorpayRefund = null;
  let refundError = null;
  try {
    if (razorpay && booking.paymentMethod === 'razorpay' && booking.paymentStatus === 'paid' && booking.paymentId && refundAmount > 0) {
      razorpayRefund = await razorpay.payments.refund(booking.paymentId, {
        amount: Math.round(refundAmount * 100),
        speed: 'optimum',
        notes: { reason: 'partner_cancellation', bookingId: String(booking._id) },
      });
    }
  } catch (err) {
    refundError = err?.error?.description || err.message;
    logger.error('[Partner Cancel] refund error (cancel still proceeds, refund marked pending):', refundError);
  }

  applyRefundToBooking({
    booking,
    refundAmount,
    refundPercent,
    reason: 'system',
    razorpayRefundId: razorpayRefund?.id || null,
    status: razorpayRefund
      ? (razorpayRefund.status === 'processed' ? 'processed' : 'pending')
      : (refundAmount > 0 ? 'pending' : 'not_applicable'),
    processedAt: razorpayRefund ? new Date() : null,
    cancelBreakdown,
  });

  if (razorpayRefund && razorpayRefund.status === 'processed') {
    booking.paymentStatus = 'refunded';
  }

  await booking.save();

  await BookedSlot.deleteMany({ booking: booking._id }).catch(() => {});

  const full = await Booking.findById(booking._id)
    .populate('parkingSpace')
    .populate('user', 'name email phone');

  emitPartnerWebhook(partner.id, 'booking.cancelled', {
    bookingId: booking._id.toString(),
    partnerCode: partner.code,
    refund: { percent: refundPercent, amount: refundAmount },
    webhookSigningSecret: partner.model.webhookSigningSecret,
    booking: serializeBooking(full),
  }).catch(() => {});

  return {
    message: 'Booking cancelled',
    booking: serializeBooking(full),
    refund: { percent: refundPercent, amount: refundAmount },
  };
};

/**
 * 10. Extend active booking duration
 */
export const extendPartnerBooking = async ({
  partnerId,
  bookingId,
  hours: rawHours,
}) => {
  const hours = toNum(rawHours, 0);
  if (hours <= 0) {
    const error = new Error('hours must be > 0');
    error.status = 400;
    throw error;
  }

  const booking = await Booking.findOne({
    _id: bookingId,
    'partner.partnerClient': partnerId,
  }).populate('parkingSpace');
  if (!booking) {
    const error = new Error('Booking not found');
    error.status = 404;
    throw error;
  }
  if (['cancelled', 'completed'].includes(booking.status)) {
    const error = new Error(
      `Cannot extend booking in status '${booking.status}'`
    );
    error.status = 400;
    throw error;
  }

  const currentEnd = booking.endTime ? new Date(booking.endTime) : new Date();
  const nextEnd = new Date(currentEnd.getTime() + hours * 60 * 60 * 1000);

  const avail = await getAvailability(booking.parkingSpace, {
    start: booking.startTime,
    end: nextEnd,
    excludeBookingId: booking._id,
  });

  if (!avail || avail.availableForWalkIn <= 0) {
    const error = new Error('Cannot extend due to capacity conflicts');
    error.status = 400;
    throw error;
  }

  booking.endTime = nextEnd;
  if (booking.status === 'active') booking.sessionEndAt = nextEnd;
  await booking.save();
  await BookedSlot.findOneAndUpdate(
    { booking: booking._id },
    { endTime: nextEnd }
  ).catch(() => {});

  const full = await Booking.findById(booking._id)
    .populate('parkingSpace')
    .populate('user', 'name email phone');
  return { message: 'Booking extended', booking: serializeBooking(full) };
};

/**
 * 11. Generate 6-digit check-in OTP
 */
export const generatePartnerCheckinOtp = async ({ partnerId, bookingId }) => {
  const booking = await Booking.findOne({
    _id: bookingId,
    'partner.partnerClient': partnerId,
  });
  if (!booking) {
    const error = new Error('Booking not found');
    error.status = 404;
    throw error;
  }
  if (booking.paymentStatus !== 'paid') {
    const error = new Error('Booking payment is not paid');
    error.status = 400;
    throw error;
  }

  const otp = generateSecureOtp(6);
  booking.otp = otp;
  booking.otpExpires = new Date(Date.now() + 10 * 60 * 1000);
  booking.otpVerified = false;
  await booking.save();

  return {
    bookingId: booking._id,
    otp,
    expiresAt: booking.otpExpires,
    type: 'checkin',
  };
};

/**
 * 12. Verify check-in OTP & activate booking
 */
export const verifyPartnerCheckinOtp = async ({
  partnerId,
  bookingId,
  otp,
}) => {
  if (!otp) {
    const error = new Error('otp is required');
    error.status = 400;
    throw error;
  }

  const booking = await Booking.findOne({
    _id: bookingId,
    'partner.partnerClient': partnerId,
  });
  if (!booking) {
    const error = new Error('Booking not found');
    error.status = 404;
    throw error;
  }
  if (!booking.otp || !booking.otpExpires) {
    const error = new Error('OTP not generated');
    error.status = 400;
    throw error;
  }
  if (new Date(booking.otpExpires) < new Date()) {
    const error = new Error('OTP expired');
    error.status = 400;
    throw error;
  }
  if (booking.otpLocked || (booking.otpAttempts || 0) >= 5) {
    booking.otpLocked = true;
    await booking.save();
    const error = new Error('Too many failed attempts. Check-in OTP is locked. Please request a new OTP.');
    error.status = 403;
    throw error;
  }

  if (!timingSafeMatch(String(booking.otp), String(otp))) {
    booking.otpAttempts = (booking.otpAttempts || 0) + 1;
    if (booking.otpAttempts >= 5) {
      booking.otpLocked = true;
    }
    await booking.save();
    const remaining = Math.max(0, 5 - booking.otpAttempts);
    const error = new Error(`Invalid OTP. ${remaining} attempts remaining.`);
    error.status = 400;
    throw error;
  }
  booking.otpAttempts = 0;
  booking.otpLocked = false;

  if (!['accepted', 'confirmed'].includes(booking.status)) {
    const error = new Error(
      `Cannot check-in booking in status '${booking.status}'`
    );
    error.status = 400;
    throw error;
  }

  booking.status = 'active';
  booking.startedAt = new Date();
  booking.sessionEndAt = booking.endTime ? new Date(booking.endTime) : null;
  booking.otp = null;
  booking.otpExpires = null;
  booking.otpVerified = true;
  await booking.save();

  const full = await Booking.findById(booking._id)
    .populate('parkingSpace')
    .populate('user', 'name email phone');
  return {
    message: 'Check-in OTP verified',
    booking: serializeBooking(full),
  };
};

/**
 * 13. Generate 6-digit checkout OTP
 */
export const generatePartnerCheckoutOtp = async ({ partnerId, bookingId }) => {
  const booking = await Booking.findOne({
    _id: bookingId,
    'partner.partnerClient': partnerId,
  });
  if (!booking) {
    const error = new Error('Booking not found');
    error.status = 404;
    throw error;
  }
  if (!['active', 'overdue'].includes(booking.status)) {
    const error = new Error(
      'Checkout OTP can be generated only for active/overdue booking'
    );
    error.status = 400;
    throw error;
  }

  const otp = generateSecureOtp(6);
  booking.secondOtp = otp;
  booking.secondOtpExpires = new Date(Date.now() + 10 * 60 * 1000);
  await booking.save();

  return {
    bookingId: booking._id,
    otp,
    expiresAt: booking.secondOtpExpires,
    type: 'checkout',
  };
};

/**
 * 14. Verify checkout OTP & complete booking
 */
export const verifyPartnerCheckoutOtp = async ({
  partner,
  bookingId,
  otp,
}) => {
  if (!otp) {
    const error = new Error('otp is required');
    error.status = 400;
    throw error;
  }

  const booking = await Booking.findOne({
    _id: bookingId,
    'partner.partnerClient': partner.id,
  });
  if (!booking) {
    const error = new Error('Booking not found');
    error.status = 404;
    throw error;
  }

  if (!booking.secondOtp || !booking.secondOtpExpires) {
    const error = new Error('Checkout OTP not generated');
    error.status = 400;
    throw error;
  }
  if (new Date(booking.secondOtpExpires) < new Date()) {
    const error = new Error('Checkout OTP expired');
    error.status = 400;
    throw error;
  }
  if (booking.secondOtpLocked || (booking.secondOtpAttempts || 0) >= 5) {
    booking.secondOtpLocked = true;
    await booking.save();
    const error = new Error('Too many failed attempts. Check-out OTP is locked. Please request a new OTP.');
    error.status = 403;
    throw error;
  }

  if (!timingSafeMatch(String(booking.secondOtp), String(otp))) {
    booking.secondOtpAttempts = (booking.secondOtpAttempts || 0) + 1;
    if (booking.secondOtpAttempts >= 5) {
      booking.secondOtpLocked = true;
    }
    await booking.save();
    const remaining = Math.max(0, 5 - booking.secondOtpAttempts);
    const error = new Error(`Invalid OTP. ${remaining} attempts remaining.`);
    error.status = 400;
    throw error;
  }
  booking.secondOtpAttempts = 0;
  booking.secondOtpLocked = false;

  booking.status = 'completed';
  booking.completedAt = new Date();
  booking.secondOtp = null;
  booking.secondOtpExpires = null;
  await booking.save();

  const full = await Booking.findById(booking._id)
    .populate('parkingSpace')
    .populate('user', 'name email phone');
  emitPartnerWebhook(partner.id, 'booking.completed', {
    bookingId: booking._id.toString(),
    partnerCode: partner.code,
    webhookSigningSecret: partner.model.webhookSigningSecret,
    booking: serializeBooking(full),
  }).catch(() => {});

  return {
    message: 'Checkout OTP verified',
    booking: serializeBooking(full),
  };
};

/**
 * 15. Create Razorpay order (with idempotency)
 */
export const createPartnerPaymentOrder = async ({
  partner,
  idempotencyKey,
  body,
}) => {
  if (!razorpay) {
    const error = new Error('Razorpay is not configured on server');
    error.status = 500;
    throw error;
  }

  if (!idempotencyKey) {
    const error = new Error('Idempotency-Key header is required');
    error.status = 400;
    throw error;
  }

  const wrapped = await runWithIdempotency({
    partnerClientId: partner.id,
    route: 'partner.payment.order',
    key: String(idempotencyKey),
    requestBody: body,
    execute: async () => {
      const { bookingId, amount } = body;
      if (!bookingId) {
        return { statusCode: 400, body: { message: 'bookingId is required' } };
      }

      const booking = await Booking.findOne({
        _id: bookingId,
        'partner.partnerClient': partner.id,
      }).populate('parkingSpace');
      if (!booking) {
        return { statusCode: 404, body: { message: 'Booking not found' } };
      }

      const payable = amount
        ? Number(amount)
        : Number(
            computePrice(
              booking.parkingSpace,
              booking.startTime,
              booking.endTime
            ).amount
          );
      if (!Number.isFinite(payable) || payable <= 0) {
        return { statusCode: 400, body: { message: 'Invalid payable amount' } };
      }

      const receipt = `pt_${String(booking._id).slice(-8)}_${Date.now()
        .toString()
        .slice(-6)}`;
      const order = await razorpay.orders.create({
        amount: Math.round(payable * 100),
        currency: 'INR',
        receipt,
        payment_capture: 1,
      });

      return {
        statusCode: 200,
        body: {
          bookingId: booking._id,
          orderId: order.id,
          amount: order.amount,
          currency: order.currency,
          receipt: order.receipt,
        },
        resourceId: order.id,
      };
    },
  });

  return wrapped;
};

/**
 * 16. Verify Razorpay HMAC signature & update payment
 */
export const verifyPartnerPayment = async ({ partner, body }) => {
  if (!razorpay) {
    const error = new Error('Razorpay is not configured on server');
    error.status = 500;
    throw error;
  }

  const {
    bookingId,
    razorpay_order_id,
    razorpay_payment_id,
    razorpay_signature,
    fine,
    extend,
  } = body;

  if (
    !bookingId ||
    !razorpay_order_id ||
    !razorpay_payment_id ||
    !razorpay_signature
  ) {
    const error = new Error('Missing verification fields');
    error.status = 400;
    throw error;
  }

  const expected = crypto
    .createHmac('sha256', RAZORPAY_KEY_SECRET)
    .update(`${razorpay_order_id}|${razorpay_payment_id}`)
    .digest('hex');

  if (!timingSafeMatch(expected, razorpay_signature)) {
    const error = new Error('Invalid payment signature');
    error.status = 400;
    throw error;
  }

  const booking = await Booking.findOne({
    _id: bookingId,
    'partner.partnerClient': partner.id,
  }).populate('parkingSpace');
  if (!booking) {
    const error = new Error('Booking not found');
    error.status = 404;
    throw error;
  }

  let paidPaise = 0;
  try {
    const payment = await razorpay.payments.fetch(razorpay_payment_id);
    paidPaise = Number(payment.amount || 0);
  } catch {
    const order = await razorpay.orders.fetch(razorpay_order_id);
    paidPaise = Number(order.amount || 0);
  }

  if (!paidPaise || paidPaise <= 0) {
    const error = new Error('Could not determine paid amount');
    error.status = 400;
    throw error;
  }

  const paidAmount = Number((paidPaise / 100).toFixed(2));
  booking.totalPrice = Number(
    (Number(booking.totalPrice || 0) + paidAmount).toFixed(2)
  );
  booking.paymentStatus = 'paid';

  if (extend === true || extend === 'true' || extend === 1) {
    const currentEnd = booking.endTime
      ? new Date(booking.endTime).getTime()
      : Date.now();
    booking.endTime = new Date(currentEnd + 60 * 60 * 1000);
    await BookedSlot.findOneAndUpdate(
      { booking: booking._id },
      { endTime: booking.endTime }
    ).catch(() => {});
  }

  let fineOtp = null;
  if (fine === true || fine === 'true' || fine === 1) {
    fineOtp = generateSecureOtp(6);
    booking.secondOtp = fineOtp;
    booking.secondOtpExpires = new Date(Date.now() + 10 * 60 * 1000);
  }

  await booking.save();

  const full = await Booking.findById(booking._id)
    .populate('parkingSpace')
    .populate('user', 'name email phone');
  emitPartnerWebhook(partner.id, 'payment.verified', {
    bookingId: booking._id.toString(),
    partnerCode: partner.code,
    amount: paidAmount,
    webhookSigningSecret: partner.model.webhookSigningSecret,
    booking: serializeBooking(full),
  }).catch(() => {});

  return {
    message: 'Payment verified',
    paidAmount,
    booking: serializeBooking(full),
    checkoutOtp: fineOtp
      ? { otp: fineOtp, expiresAt: booking.secondOtpExpires }
      : null,
  };
};

/**
 * 17. Fetch refund status for cancelled booking
 */
export const getPartnerRefundByBooking = async ({ partnerId, bookingId }) => {
  const booking = await Booking.findOne({
    _id: bookingId,
    'partner.partnerClient': partnerId,
  }).lean();
  if (!booking) {
    const error = new Error('Booking not found');
    error.status = 404;
    throw error;
  }

  return {
    bookingId: booking._id,
    status: booking.status,
    paymentStatus: booking.paymentStatus,
    refund: booking.refund || { percent: 0, amount: 0 },
    cancelledAt: booking.cancelledAt || null,
  };
};

/**
 * 18. Create webhook event subscription
 */
export const createPartnerWebhookSubscription = async ({
  partnerId,
  body,
}) => {
  const { url, events, secretOverride } = body;
  if (!url) {
    const error = new Error('url is required');
    error.status = 400;
    throw error;
  }

  let parsedUrl;
  try {
    parsedUrl = new URL(url);
  } catch {
    const error = new Error('Invalid webhook url');
    error.status = 400;
    throw error;
  }
  if (!['http:', 'https:'].includes(parsedUrl.protocol)) {
    const error = new Error('Webhook URL must be http/https');
    error.status = 400;
    throw error;
  }

  const sub = await PartnerWebhookSubscription.create({
    partnerClient: partnerId,
    url,
    events: Array.isArray(events) && events.length > 0 ? events : ['*'],
    secretOverride: secretOverride || null,
    isActive: true,
  });

  return {
    message: 'Webhook subscription created',
    subscription: {
      id: sub._id,
      url: sub.url,
      events: sub.events,
      isActive: sub.isActive,
    },
  };
};

/**
 * 19. Delete webhook event subscription
 */
export const deletePartnerWebhookSubscription = async ({
  partnerId,
  subId,
}) => {
  const sub = await PartnerWebhookSubscription.findOneAndDelete({
    _id: subId,
    partnerClient: partnerId,
  });
  if (!sub) {
    const error = new Error('Subscription not found');
    error.status = 404;
    throw error;
  }
  return { message: 'Webhook subscription deleted' };
};
