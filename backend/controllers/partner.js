import crypto from 'crypto';
import Razorpay from 'razorpay';
import axios from 'axios';
import Booking from '../models/Booking.js';
import BookedSlot from '../models/BookedSlot.js';
import ParkingSpace from '../models/ParkingSpace.js';
import User from '../models/User.js';
import PartnerIdempotency from '../models/PartnerIdempotency.js';
import PartnerWebhookSubscription from '../models/PartnerWebhookSubscription.js';
import SystemConfig from '../models/SystemConfig.js';
import { getAvailability } from '../services/availabilityService.js';

const RAZORPAY_KEY_ID = process.env.RAZORPAY_KEY_ID || '';
const RAZORPAY_KEY_SECRET = process.env.RAZORPAY_KEY_SECRET || '';
const razorpay = RAZORPAY_KEY_ID && RAZORPAY_KEY_SECRET
  ? new Razorpay({ key_id: RAZORPAY_KEY_ID, key_secret: RAZORPAY_KEY_SECRET })
  : null;

const hash = (value) =>
  crypto.createHash('sha256').update(typeof value === 'string' ? value : JSON.stringify(value)).digest('hex');

const toNum = (v, d = 0) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : d;
};

const normalizePhotoUrl = (req, value) => {
  if (!value) return value;
  if (String(value).startsWith('http://') || String(value).startsWith('https://')) return value;
  if (String(value).startsWith('/')) return `${req.protocol}://${req.get('host')}${value}`;
  return `${req.protocol}://${req.get('host')}/uploads/${value}`;
};

// Delegates to the shared availabilityService (also used by the buyer/seller
// APIs) instead of the partner API's own booking-count query, which missed
// 'overdue' and open-ended walk-in pay-out bookings whenever their own
// scheduled endTime had already passed — the same root cause as the
// buyer-facing "shows available but is actually full" bug. Kept as a thin
// wrapper (same signature: parkingId, start, end -> occupied count) so every
// call site below is unchanged. Deliberately does NOT apply the walk-in
// reserve or vehicleType scoping — the partner API has never had either, and
// changing that now would be a behavior change for a live external
// integration, not a bug fix.
const computeBookedCount = async (parkingId, start, end) => {
  if (!start || !end) return 0;
  const avail = await getAvailability(parkingId, { start, end });
  return avail ? avail.occupied : 0;
};

const computePrice = (parkingSpace, start, end) => {
  const startTs = new Date(start).getTime();
  const endTs = new Date(end).getTime();
  const hours = Math.max(1, Math.ceil((endTs - startTs) / (1000 * 60 * 60)));
  const base = Number(parkingSpace.priceParking ?? parkingSpace.pricePerHour ?? 0);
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

const runWithIdempotency = async ({ partnerClientId, route, key, requestBody, execute }) => {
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
    return { replay: true, statusCode: existing.statusCode, body: existing.responseBody };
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

  return { replay: false, statusCode: result.statusCode || 200, body: safeBody };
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
      const secret = sub.secretOverride || payload?.webhookSigningSecret || '';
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
        .catch((err) => console.warn('[partner webhook delivery failed]', sub.url, err.message));
    }
  } catch (error) {
    console.error('[emitPartnerWebhook] error', error);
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

export const partnerHealth = async (req, res) => {
  return res.status(200).json({
    ok: true,
    partner: req.partner?.code || null,
    time: new Date().toISOString(),
    service: 'partner-v1',
  });
};

export const getPartnerParkingSpaces = async (req, res) => {
  try {
    const { lat, lng, radius, startTime, endTime, onlyAvailable = 'true' } = req.query;
    const query = { isDeleted: { $ne: true } };

    if (lat && lng) {
      const maxDistance = radius ? Number(radius) : 5000;
      query.location = {
        $near: {
          $geometry: { type: 'Point', coordinates: [Number(lng), Number(lat)] },
          $maxDistance: maxDistance,
        },
      };
    }

    const items = await ParkingSpace.find(query).populate('owner', 'name').lean();
    const parsedStart = startTime ? new Date(startTime) : null;
    const parsedEnd = endTime ? new Date(endTime) : null;

    const hasWindow = parsedStart && parsedEnd && parsedEnd > parsedStart;
    // Fetched once for the whole list instead of once per space — see
    // availabilityService.js's resolveReserve for the N+1 this avoids.
    const config = await SystemConfig.findOne();
    const out = [];
    for (const p of items) {
      const totalSpots = toNum(p.totalSpots, 1);
      // Always computed live — never falls back to the stored availableSpots
      // field, which drifts (see availabilityService.js for why).
      const avail = await getAvailability(p, {
        start: hasWindow ? parsedStart : undefined,
        end: hasWindow ? parsedEnd : undefined,
        config,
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
        photos: Array.isArray(p.photos) ? p.photos.map((ph) => normalizePhotoUrl(req, ph)) : [],
        owner: p.owner,
      });
    }

    return res.status(200).json({ spaces: out });
  } catch (error) {
    console.error('[getPartnerParkingSpaces] error', error);
    return res.status(500).json({ message: 'Failed to get parking spaces', error: error.message });
  }
};

export const getPartnerParkingSpaceById = async (req, res) => {
  try {
    const space = await ParkingSpace.findById(req.params.spaceId).populate('owner', 'name email').lean();
    if (!space || space.isDeleted) return res.status(404).json({ message: 'Parking space not found' });

    const avail = await getAvailability(space, {});

    return res.status(200).json({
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
      photos: Array.isArray(space.photos) ? space.photos.map((ph) => normalizePhotoUrl(req, ph)) : [],
      owner: space.owner,
    });
  } catch (error) {
    console.error('[getPartnerParkingSpaceById] error', error);
    return res.status(500).json({ message: 'Failed to get parking space', error: error.message });
  }
};

export const getPartnerParkingAvailability = async (req, res) => {
  try {
    const { spaceId } = req.params;
    const { startTime, endTime } = req.query;
    const space = await ParkingSpace.findById(spaceId).lean();
    if (!space || space.isDeleted) return res.status(404).json({ message: 'Parking space not found' });

    const totalSpots = toNum(space.totalSpots, 1);
    if (!startTime || !endTime) {
      const avail = await getAvailability(space, {});
      return res.status(200).json({
        spaceId,
        totalSpots,
        availableSpots: avail ? avail.availableForWalkIn : totalSpots,
        window: null,
      });
    }

    const start = new Date(startTime);
    const end = new Date(endTime);
    if (isNaN(start) || isNaN(end) || end <= start) {
      return res.status(400).json({ message: 'Invalid startTime/endTime' });
    }

    const booked = await computeBookedCount(space._id, start, end);
    return res.status(200).json({
      spaceId,
      totalSpots,
      bookedSpots: booked,
      availableSpots: Math.max(0, totalSpots - booked),
      window: { startTime: start, endTime: end },
    });
  } catch (error) {
    console.error('[getPartnerParkingAvailability] error', error);
    return res.status(500).json({ message: 'Failed to get availability', error: error.message });
  }
};

export const quotePartnerBooking = async (req, res) => {
  try {
    const { parkingSpaceId, startTime, endTime } = req.body;
    if (!parkingSpaceId || !startTime || !endTime) {
      return res.status(400).json({ message: 'parkingSpaceId, startTime, endTime are required' });
    }

    const space = await ParkingSpace.findById(parkingSpaceId).lean();
    if (!space || space.isDeleted) return res.status(404).json({ message: 'Parking space not found' });

    const start = new Date(startTime);
    const end = new Date(endTime);
    if (isNaN(start) || isNaN(end) || end <= start) {
      return res.status(400).json({ message: 'Invalid startTime/endTime' });
    }

    const totalSpots = toNum(space.totalSpots, 1);
    const overlapping = await computeBookedCount(space._id, start, end);
    const availableSpots = Math.max(0, totalSpots - overlapping);

    const price = computePrice(space, start, end);
    return res.status(200).json({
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
    });
  } catch (error) {
    console.error('[quotePartnerBooking] error', error);
    return res.status(500).json({ message: 'Failed to quote booking', error: error.message });
  }
};

export const createPartnerBooking = async (req, res) => {
  try {
    const idempotencyKey = req.headers['idempotency-key'] || req.body.idempotencyKey;
    if (!idempotencyKey) {
      return res.status(400).json({ message: 'Idempotency-Key header is required' });
    }

    const wrapped = await runWithIdempotency({
      partnerClientId: req.partner.id,
      route: 'partner.booking.create',
      key: String(idempotencyKey),
      requestBody: req.body,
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
        } = req.body;

        if (!parkingSpaceId || !startTime || !endTime || !customer) {
          return { statusCode: 400, body: { message: 'parkingSpaceId, startTime, endTime, customer are required' } };
        }

        const parkingSpace = await ParkingSpace.findById(parkingSpaceId);
        if (!parkingSpace || parkingSpace.isDeleted) {
          return { statusCode: 404, body: { message: 'Parking space not found' } };
        }

        const parsedStart = new Date(startTime);
        const parsedEnd = new Date(endTime);
        if (isNaN(parsedStart) || isNaN(parsedEnd) || parsedEnd <= parsedStart) {
          return { statusCode: 400, body: { message: 'Invalid startTime/endTime' } };
        }

        const totalSpots = toNum(parkingSpace.totalSpots, 1);
        const overlappingCount = await computeBookedCount(parkingSpace._id, parsedStart, parsedEnd);
        if (overlappingCount >= totalSpots) {
          return {
            statusCode: 400,
            body: { message: 'No slots available for selected time interval', totalSpots, overlappingCount },
          };
        }

        const user = await ensurePartnerCustomer(req.partner.code, customer);
        const price = computePrice(parkingSpace, parsedStart, parsedEnd);

        const booking = await Booking.create({
          user: user._id,
          parkingSpace: parkingSpace._id,
          providerId: parkingSpace.owner,
          startTime: parsedStart,
          endTime: parsedEnd,
          pricePerHour: price.perHour,
          totalPrice: 0,
          vehicleNumber,
          vehicleType,
          vehicleModel,
          contactNumber: contactNumber || customer.phone || null,
          chassisNumber,
          status: 'accepted',
          paymentStatus: 'pending',
          partner: {
            partnerClient: req.partner.id,
            partnerCode: req.partner.code,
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

        emitPartnerWebhook(req.partner.id, 'booking.created', {
          bookingId: booking._id.toString(),
          partnerCode: req.partner.code,
          vendorBookingRef: vendorBookingRef || null,
          webhookSigningSecret: req.partner.model.webhookSigningSecret,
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

    return res.status(wrapped.statusCode).json(wrapped.body);
  } catch (error) {
    console.error('[createPartnerBooking] error', error);
    return res.status(500).json({ message: 'Failed to create booking', error: error.message });
  }
};

export const listPartnerBookings = async (req, res) => {
  try {
    const { status, vendorBookingRef, startDate, endDate, page = 1, limit = 20 } = req.query;
    const query = { 'partner.partnerClient': req.partner.id };

    if (status) query.status = String(status);
    if (vendorBookingRef) query['partner.vendorBookingRef'] = String(vendorBookingRef);
    if (startDate || endDate) {
      query.createdAt = {};
      if (startDate) query.createdAt.$gte = new Date(startDate);
      if (endDate) query.createdAt.$lte = new Date(endDate);
    }

    const pg = Math.max(1, Number(page) || 1);
    const lim = Math.min(100, Math.max(1, Number(limit) || 20));

    const [total, bookings] = await Promise.all([
      Booking.countDocuments(query),
      Booking.find(query)
        .populate('parkingSpace')
        .populate('user', 'name email phone')
        .sort('-createdAt')
        .skip((pg - 1) * lim)
        .limit(lim),
    ]);

    return res.status(200).json({
      page: pg,
      limit: lim,
      total,
      bookings: bookings.map(serializeBooking),
    });
  } catch (error) {
    console.error('[listPartnerBookings] error', error);
    return res.status(500).json({ message: 'Failed to list bookings', error: error.message });
  }
};

export const getPartnerBookingById = async (req, res) => {
  try {
    const booking = await Booking.findOne({
      _id: req.params.bookingId,
      'partner.partnerClient': req.partner.id,
    })
      .populate('parkingSpace')
      .populate('user', 'name email phone');

    if (!booking) return res.status(404).json({ message: 'Booking not found' });
    return res.status(200).json({ booking: serializeBooking(booking) });
  } catch (error) {
    console.error('[getPartnerBookingById] error', error);
    return res.status(500).json({ message: 'Failed to get booking', error: error.message });
  }
};

export const cancelPartnerBooking = async (req, res) => {
  try {
    const booking = await Booking.findOne({
      _id: req.params.bookingId,
      'partner.partnerClient': req.partner.id,
    });
    if (!booking) return res.status(404).json({ message: 'Booking not found' });

    if (['completed', 'active', 'overdue', 'cancelled'].includes(booking.status)) {
      return res.status(400).json({ message: `Cannot cancel booking in status '${booking.status}'` });
    }

    let hoursUntilStart = Infinity;
    if (booking.startTime) {
      const startTs = new Date(booking.startTime).getTime();
      if (!isNaN(startTs)) hoursUntilStart = (startTs - Date.now()) / (1000 * 60 * 60);
    }
    if (hoursUntilStart <= 1) {
      return res.status(400).json({ message: 'Cancellation not allowed within 1 hour of start time' });
    }

    const computeCancelRefundPercent = (hrs) => {
      if (hrs > 3) return 60;
      if (hrs > 2) return 40;
      if (hrs > 1) return 10;
      return 0;
    };

    const refundPercent = computeCancelRefundPercent(hoursUntilStart);
    const paidAmount = Number(booking.totalPrice || 0);
    const refundAmount = Number((paidAmount * (refundPercent / 100)).toFixed(2));

    booking.status = 'cancelled';
    booking.cancelledAt = new Date();
    booking.refund = { percent: refundPercent, amount: refundAmount, processedAt: null };
    await booking.save();

    await BookedSlot.deleteMany({ booking: booking._id }).catch(() => {});

    const full = await Booking.findById(booking._id).populate('parkingSpace').populate('user', 'name email phone');
    emitPartnerWebhook(req.partner.id, 'booking.cancelled', {
      bookingId: booking._id.toString(),
      partnerCode: req.partner.code,
      refund: { percent: refundPercent, amount: refundAmount },
      webhookSigningSecret: req.partner.model.webhookSigningSecret,
      booking: serializeBooking(full),
    }).catch(() => {});

    return res.status(200).json({
      message: 'Booking cancelled',
      booking: serializeBooking(full),
      refund: { percent: refundPercent, amount: refundAmount },
    });
  } catch (error) {
    console.error('[cancelPartnerBooking] error', error);
    return res.status(500).json({ message: 'Failed to cancel booking', error: error.message });
  }
};

export const extendPartnerBooking = async (req, res) => {
  try {
    const hours = toNum(req.body.hours, 0);
    if (hours <= 0) return res.status(400).json({ message: 'hours must be > 0' });

    const booking = await Booking.findOne({
      _id: req.params.bookingId,
      'partner.partnerClient': req.partner.id,
    }).populate('parkingSpace');
    if (!booking) return res.status(404).json({ message: 'Booking not found' });
    if (['cancelled', 'completed'].includes(booking.status)) {
      return res.status(400).json({ message: `Cannot extend booking in status '${booking.status}'` });
    }

    const currentEnd = booking.endTime ? new Date(booking.endTime) : new Date();
    const nextEnd = new Date(currentEnd.getTime() + hours * 60 * 60 * 1000);

    const avail = await getAvailability(booking.parkingSpace, {
      start: booking.startTime,
      end: nextEnd,
      excludeBookingId: booking._id,
    });

    if (!avail || avail.availableForWalkIn <= 0) {
      return res.status(400).json({ message: 'Cannot extend due to capacity conflicts' });
    }

    booking.endTime = nextEnd;
    if (booking.status === 'active') booking.sessionEndAt = nextEnd;
    await booking.save();
    await BookedSlot.findOneAndUpdate({ booking: booking._id }, { endTime: nextEnd }).catch(() => {});

    const full = await Booking.findById(booking._id).populate('parkingSpace').populate('user', 'name email phone');
    return res.status(200).json({ message: 'Booking extended', booking: serializeBooking(full) });
  } catch (error) {
    console.error('[extendPartnerBooking] error', error);
    return res.status(500).json({ message: 'Failed to extend booking', error: error.message });
  }
};

export const generatePartnerCheckinOtp = async (req, res) => {
  try {
    const booking = await Booking.findOne({
      _id: req.params.bookingId,
      'partner.partnerClient': req.partner.id,
    });
    if (!booking) return res.status(404).json({ message: 'Booking not found' });
    if (booking.paymentStatus !== 'paid') return res.status(400).json({ message: 'Booking payment is not paid' });

    const otp = String(Math.floor(100000 + Math.random() * 900000));
    booking.otp = otp;
    booking.otpExpires = new Date(Date.now() + 10 * 60 * 1000);
    booking.otpVerified = false;
    await booking.save();

    return res.status(200).json({
      bookingId: booking._id,
      otp,
      expiresAt: booking.otpExpires,
      type: 'checkin',
    });
  } catch (error) {
    console.error('[generatePartnerCheckinOtp] error', error);
    return res.status(500).json({ message: 'Failed to generate check-in OTP', error: error.message });
  }
};

export const verifyPartnerCheckinOtp = async (req, res) => {
  try {
    const { otp } = req.body;
    if (!otp) return res.status(400).json({ message: 'otp is required' });

    const booking = await Booking.findOne({
      _id: req.params.bookingId,
      'partner.partnerClient': req.partner.id,
    });
    if (!booking) return res.status(404).json({ message: 'Booking not found' });
    if (!booking.otp || !booking.otpExpires) return res.status(400).json({ message: 'OTP not generated' });
    if (new Date(booking.otpExpires) < new Date()) return res.status(400).json({ message: 'OTP expired' });
    if (String(booking.otp) !== String(otp)) return res.status(400).json({ message: 'Invalid OTP' });

    if (!['accepted', 'confirmed'].includes(booking.status)) {
      return res.status(400).json({ message: `Cannot check-in booking in status '${booking.status}'` });
    }

    booking.status = 'active';
    booking.startedAt = new Date();
    booking.sessionEndAt = booking.endTime ? new Date(booking.endTime) : null;
    booking.otp = null;
    booking.otpExpires = null;
    booking.otpVerified = true;
    await booking.save();
    // availableSpots is no longer decremented/stored here — the booking's
    // status ('active') is what availability is now derived from live.

    const full = await Booking.findById(booking._id).populate('parkingSpace').populate('user', 'name email phone');
    return res.status(200).json({ message: 'Check-in OTP verified', booking: serializeBooking(full) });
  } catch (error) {
    console.error('[verifyPartnerCheckinOtp] error', error);
    return res.status(500).json({ message: 'Failed to verify check-in OTP', error: error.message });
  }
};

export const generatePartnerCheckoutOtp = async (req, res) => {
  try {
    const booking = await Booking.findOne({
      _id: req.params.bookingId,
      'partner.partnerClient': req.partner.id,
    });
    if (!booking) return res.status(404).json({ message: 'Booking not found' });
    if (!['active', 'overdue'].includes(booking.status)) {
      return res.status(400).json({ message: 'Checkout OTP can be generated only for active/overdue booking' });
    }

    const otp = String(Math.floor(100000 + Math.random() * 900000));
    booking.secondOtp = otp;
    booking.secondOtpExpires = new Date(Date.now() + 10 * 60 * 1000);
    await booking.save();

    return res.status(200).json({
      bookingId: booking._id,
      otp,
      expiresAt: booking.secondOtpExpires,
      type: 'checkout',
    });
  } catch (error) {
    console.error('[generatePartnerCheckoutOtp] error', error);
    return res.status(500).json({ message: 'Failed to generate checkout OTP', error: error.message });
  }
};

export const verifyPartnerCheckoutOtp = async (req, res) => {
  try {
    const { otp } = req.body;
    if (!otp) return res.status(400).json({ message: 'otp is required' });

    const booking = await Booking.findOne({
      _id: req.params.bookingId,
      'partner.partnerClient': req.partner.id,
    });
    if (!booking) return res.status(404).json({ message: 'Booking not found' });

    if (!booking.secondOtp || !booking.secondOtpExpires) {
      return res.status(400).json({ message: 'Checkout OTP not generated' });
    }
    if (new Date(booking.secondOtpExpires) < new Date()) {
      return res.status(400).json({ message: 'Checkout OTP expired' });
    }
    if (String(booking.secondOtp) !== String(otp)) return res.status(400).json({ message: 'Invalid OTP' });

    booking.status = 'completed';
    booking.completedAt = new Date();
    booking.secondOtp = null;
    booking.secondOtpExpires = null;
    await booking.save();
    // availableSpots is no longer stored/incremented here — the booking's
    // status ('completed') is what availability is now derived from live.

    const full = await Booking.findById(booking._id).populate('parkingSpace').populate('user', 'name email phone');
    emitPartnerWebhook(req.partner.id, 'booking.completed', {
      bookingId: booking._id.toString(),
      partnerCode: req.partner.code,
      webhookSigningSecret: req.partner.model.webhookSigningSecret,
      booking: serializeBooking(full),
    }).catch(() => {});

    return res.status(200).json({ message: 'Checkout OTP verified', booking: serializeBooking(full) });
  } catch (error) {
    console.error('[verifyPartnerCheckoutOtp] error', error);
    return res.status(500).json({ message: 'Failed to verify checkout OTP', error: error.message });
  }
};

export const createPartnerPaymentOrder = async (req, res) => {
  try {
    if (!razorpay) {
      return res.status(500).json({ message: 'Razorpay is not configured on server' });
    }

    const idempotencyKey = req.headers['idempotency-key'] || req.body.idempotencyKey;
    if (!idempotencyKey) {
      return res.status(400).json({ message: 'Idempotency-Key header is required' });
    }

    const wrapped = await runWithIdempotency({
      partnerClientId: req.partner.id,
      route: 'partner.payment.order',
      key: String(idempotencyKey),
      requestBody: req.body,
      execute: async () => {
        const { bookingId, amount } = req.body;
        if (!bookingId) return { statusCode: 400, body: { message: 'bookingId is required' } };

        const booking = await Booking.findOne({
          _id: bookingId,
          'partner.partnerClient': req.partner.id,
        }).populate('parkingSpace');
        if (!booking) return { statusCode: 404, body: { message: 'Booking not found' } };

        const payable = amount
          ? Number(amount)
          : Number(computePrice(booking.parkingSpace, booking.startTime, booking.endTime).amount);
        if (!Number.isFinite(payable) || payable <= 0) {
          return { statusCode: 400, body: { message: 'Invalid payable amount' } };
        }

        const receipt = `pt_${String(booking._id).slice(-8)}_${Date.now().toString().slice(-6)}`;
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

    return res.status(wrapped.statusCode).json(wrapped.body);
  } catch (error) {
    console.error('[createPartnerPaymentOrder] error', error);
    return res.status(500).json({ message: 'Failed to create payment order', error: error.message });
  }
};

export const verifyPartnerPayment = async (req, res) => {
  try {
    if (!razorpay) {
      return res.status(500).json({ message: 'Razorpay is not configured on server' });
    }

    const {
      bookingId,
      razorpay_order_id,
      razorpay_payment_id,
      razorpay_signature,
      fine,
      extend,
    } = req.body;

    if (!bookingId || !razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
      return res.status(400).json({ message: 'Missing verification fields' });
    }

    const expected = crypto
      .createHmac('sha256', RAZORPAY_KEY_SECRET)
      .update(`${razorpay_order_id}|${razorpay_payment_id}`)
      .digest('hex');

    if (expected !== razorpay_signature) {
      return res.status(400).json({ message: 'Invalid payment signature' });
    }

    const booking = await Booking.findOne({
      _id: bookingId,
      'partner.partnerClient': req.partner.id,
    }).populate('parkingSpace');
    if (!booking) return res.status(404).json({ message: 'Booking not found' });

    let paidPaise = 0;
    try {
      const payment = await razorpay.payments.fetch(razorpay_payment_id);
      paidPaise = Number(payment.amount || 0);
    } catch {
      const order = await razorpay.orders.fetch(razorpay_order_id);
      paidPaise = Number(order.amount || 0);
    }

    if (!paidPaise || paidPaise <= 0) {
      return res.status(400).json({ message: 'Could not determine paid amount' });
    }

    const paidAmount = Number((paidPaise / 100).toFixed(2));
    booking.totalPrice = Number((Number(booking.totalPrice || 0) + paidAmount).toFixed(2));
    booking.paymentStatus = 'paid';

    if (extend === true || extend === 'true' || extend === 1) {
      const currentEnd = booking.endTime ? new Date(booking.endTime).getTime() : Date.now();
      booking.endTime = new Date(currentEnd + 60 * 60 * 1000);
      await BookedSlot.findOneAndUpdate({ booking: booking._id }, { endTime: booking.endTime }).catch(() => {});
    }

    let fineOtp = null;
    if (fine === true || fine === 'true' || fine === 1) {
      fineOtp = String(Math.floor(100000 + Math.random() * 900000));
      booking.secondOtp = fineOtp;
      booking.secondOtpExpires = new Date(Date.now() + 10 * 60 * 1000);
    }

    await booking.save();

    const full = await Booking.findById(booking._id).populate('parkingSpace').populate('user', 'name email phone');
    emitPartnerWebhook(req.partner.id, 'payment.verified', {
      bookingId: booking._id.toString(),
      partnerCode: req.partner.code,
      amount: paidAmount,
      webhookSigningSecret: req.partner.model.webhookSigningSecret,
      booking: serializeBooking(full),
    }).catch(() => {});

    return res.status(200).json({
      message: 'Payment verified',
      paidAmount,
      booking: serializeBooking(full),
      checkoutOtp: fineOtp ? { otp: fineOtp, expiresAt: booking.secondOtpExpires } : null,
    });
  } catch (error) {
    console.error('[verifyPartnerPayment] error', error);
    return res.status(500).json({ message: 'Failed to verify payment', error: error.message });
  }
};

export const getPartnerRefundByBooking = async (req, res) => {
  try {
    const booking = await Booking.findOne({
      _id: req.params.bookingId,
      'partner.partnerClient': req.partner.id,
    }).lean();
    if (!booking) return res.status(404).json({ message: 'Booking not found' });

    return res.status(200).json({
      bookingId: booking._id,
      status: booking.status,
      paymentStatus: booking.paymentStatus,
      refund: booking.refund || { percent: 0, amount: 0 },
      cancelledAt: booking.cancelledAt || null,
    });
  } catch (error) {
    console.error('[getPartnerRefundByBooking] error', error);
    return res.status(500).json({ message: 'Failed to get refund details', error: error.message });
  }
};

export const createPartnerWebhookSubscription = async (req, res) => {
  try {
    const { url, events, secretOverride } = req.body;
    if (!url) return res.status(400).json({ message: 'url is required' });

    let parsedUrl;
    try {
      parsedUrl = new URL(url);
    } catch {
      return res.status(400).json({ message: 'Invalid webhook url' });
    }
    if (!['http:', 'https:'].includes(parsedUrl.protocol)) {
      return res.status(400).json({ message: 'Webhook URL must be http/https' });
    }

    const sub = await PartnerWebhookSubscription.create({
      partnerClient: req.partner.id,
      url,
      events: Array.isArray(events) && events.length > 0 ? events : ['*'],
      secretOverride: secretOverride || null,
      isActive: true,
    });

    return res.status(201).json({
      message: 'Webhook subscription created',
      subscription: {
        id: sub._id,
        url: sub.url,
        events: sub.events,
        isActive: sub.isActive,
      },
    });
  } catch (error) {
    console.error('[createPartnerWebhookSubscription] error', error);
    return res.status(500).json({ message: 'Failed to create webhook subscription', error: error.message });
  }
};

export const deletePartnerWebhookSubscription = async (req, res) => {
  try {
    const sub = await PartnerWebhookSubscription.findOneAndDelete({
      _id: req.params.id,
      partnerClient: req.partner.id,
    });
    if (!sub) return res.status(404).json({ message: 'Subscription not found' });
    return res.status(200).json({ message: 'Webhook subscription deleted' });
  } catch (error) {
    console.error('[deletePartnerWebhookSubscription] error', error);
    return res.status(500).json({ message: 'Failed to delete webhook subscription', error: error.message });
  }
};
