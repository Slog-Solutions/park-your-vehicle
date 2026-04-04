import mongoose from 'mongoose';
import crypto from 'crypto';
import Twilio from 'twilio';
import Booking from '../models/Booking.js';
import ParkingSpace from '../models/ParkingSpace.js';
import ParkFinderSecondUser from '../models/User.js';
import UserToken from '../models/UserToken.js';
import NotificationService from '../service/NotificationService.js';
import BookedSlot from '../models/BookedSlot.js';
import { sendNotificationToUser } from '../cronjob.js';
import axios from 'axios';
import { sendBulkSms } from '../utils/sendBulkSms.js';

const twilioClient =
  process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN
    ? Twilio(process.env.TWILIO_ACCOUNT_SID, process.env.TWILIO_AUTH_TOKEN)
    : null;
const TWILIO_FROM_NUMBER = process.env.TWILIO_PHONE_NUMBER || '';
const TWILIO_MESSAGING_SERVICE_SID = process.env.TWILIO_MESSAGING_SERVICE_SID || '';
const TWILIO_VERIFY_SID = process.env.TWILIO_VERIFY_SERVICE_SID || '';

// Simple notification placeholder
const sendNotification = (email, subject, message) => {
  console.log(`Notification sent to ${email}: ${subject} - ${message}`);
};

const bookingTimers = new Map();

/* -------------------- helpers -------------------- */

// export const releaseParkingSpot = async (parkingId, booking = null) => {
//   try {
//     if (!parkingId) return null;

//     const parking = await ParkingSpace.findById(parkingId);
//     if (!parking) return null;

//     const current = typeof parking.availableSpots === 'number' ? parking.availableSpots : 0;
//     const total = typeof parking.totalSpots === 'number' && parking.totalSpots >= 0 ? parking.totalSpots : null;
//     let newAvailable = current + 1;
//     if (total !== null) newAvailable = Math.min(newAvailable, total);
//     if (newAvailable === current) return parking;

//     parking.availableSpots = newAvailable;
//     await parking.save();

//     try {
//       const io = global.io;
//       if (io) {
//         io.emit('parking-released', { parkingId: parking._id.toString(), availableSpots: parking.availableSpots });
//         if (booking && booking.user) {
//           io.to(booking.user.toString()).emit('booking-completed', { bookingId: booking._id.toString() });
//         }
//       }
//     } catch (e) {
//       console.warn('[releaseParkingSpot] socket emit error', e);
//     }

//     return parking;
//   } catch (err) {
//     console.error('[releaseParkingSpot] error', err);
//     return null;
//   }
// };



const markBookingCompleted = async (bookingId) => {
  try {
    const booking = await Booking.findById(bookingId);
    if (!booking) return;

    if (['completed', 'cancelled', 'rejected'].includes(booking.status)) return;

    booking.status = 'completed';
    booking.completedAt = new Date();

    if (!booking.endedAt) booking.endedAt = booking.sessionEndAt ? booking.sessionEndAt : new Date();
    if (!booking.endTime) booking.endTime = booking.sessionEndAt ? booking.sessionEndAt : booking.endedAt;

    await booking.save();

    if (bookingTimers.has(bookingId.toString())) {
      clearTimeout(bookingTimers.get(bookingId.toString()));
      bookingTimers.delete(bookingId.toString());
    }

    // if (booking.parkingSpace) {
    //   await releaseParkingSpot(booking.parkingSpace, booking);
    // }

    try {
      const io = global.io;
      if (io) {
        const populated = await Booking.findById(booking._id).populate('parkingSpace').populate('user', 'name email');
        io.emit('booking-updated', { booking: populated });
        if (booking.user) io.to(booking.user.toString()).emit('booking-completed', { bookingId: booking._id.toString() });
      }
    } catch (emitErr) {
      console.warn('[markBookingCompleted] emit error', emitErr);
    }
  } catch (err) {
    console.error('markBookingCompleted error:', err);
  }
};

/**
 * Periodic cleanup:
 * - For bookings whose sessionEndAt <= now and status in ['confirmed','active'] -> mark as 'overdue'
 * - DO NOT auto-complete or release spot here. Provider must complete after secondOtp verification.
 */
const cleanupOverdueBookings = async () => {
  try {
    const now = new Date();
    const overdue = await Booking.find({
        $or: [
    { sessionEndAt: { $lte: now } },
    { endTime: { $lte: now } }   // ✅ fallback
  ],
      
      status: { $in: ['confirmed', 'active'] },
      overdueFinePaid: { $ne: true } 
    });

for (const b of overdue) {
  const end = b.sessionEndAt || b.endTime;
  if (!end) continue;

  if (b.overdueFinePaid === true ) continue;

  if (end <= now) {
    const updatedBooking = await Booking.findOneAndUpdate(
      {
        _id: b._id,
        status: { $in: ['confirmed', 'active'] },
        overdueFinePaid: { $ne: true },
      },
      {
        $set: {
          status: 'overdue',
          // overdueFinePaid: false,
        },
      },
      { new: true }
    );

    if (!updatedBooking) continue;

    try {
      if (global.io) {
        const populated = await Booking.findById(updatedBooking._id)
          .populate('parkingSpace')
          .populate('user', 'name email');

        global.io.emit('booking-updated', { booking: populated });

        if (updatedBooking.user) {
          global.io.to(updatedBooking.user.toString()).emit('booking-overdue', {
            bookingId: updatedBooking._id.toString(),
          });
        }
      }
    } catch (err) {
      console.warn(err);
    }
  }
}
  } catch (err) {
    console.error('cleanupOverdueBookings error', err);
  }
};

// setInterval(cleanupOverdueBookings, 60 * 1000);
// cleanupOverdueBookings().catch((e) => console.error(e));

/* -------------------- controllers -------------------- */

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
    } = req.body;

    if (!parkingSpaceId) return res.status(400).json({ message: 'parkingSpaceId required' });

    const parkingSpace = await ParkingSpace.findById(parkingSpaceId);
    if (!parkingSpace) return res.status(404).json({ message: 'Parking space not found' });

    // Use the price field your project expects:
    const pricePerHour = parkingSpace.priceParking ?? parkingSpace.pricePerHour;
    if (!startTime || !endTime || !pricePerHour) {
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

    // Overlap count
    const overlappingStatuses = ['pending', 'accepted', 'confirmed', 'active'];
    const overlapQuery = {
      parkingSpace: parkingSpace._id,
      startTime: { $lt: parsedEnd },
      endTime: { $gt: parsedStart },
      status: { $in: overlappingStatuses },
      paymentStatus: "paid"
    };

    const overlappingCount = await Booking.countDocuments(overlapQuery);
    const totalSpots = Number(parkingSpace.totalSpots ?? 1);

    if (overlappingCount >= totalSpots) {
      return res.status(400).json({ message: 'No slots available for the selected time interval' });
    }

    // Create booking
    const booking = new Booking({
      user: req.user._id,
      parkingSpace: parkingSpaceId,
      startTime: parsedStart,
      endTime: parsedEnd,
      totalPrice: 0,
      pricePerHour,
      vehicleNumber,
      vehicleType,
      vehicleModel,
      contactNumber,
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

    await booking.save();
await sendNotificationToUser(
  booking,
  "Booking Created",
  "Your parking is booked. Pay now to avoid cancellation."
);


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

    return res.status(201).json({ message: 'Booking created and auto-accepted; proceed to payment', booking });
  } catch (error) {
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

// const sendBookingOtpSms = async ({ to, otp, bookingId, purpose = 'check-in' }) => {
//   if (!twilioClient) {
//     throw new Error('Twilio is not configured on server');
//   }

//   const toPhone = normalizePhoneNumber(to);
//   if (!toPhone) {
//     throw new Error('Valid mobile number is required to send OTP');
//   }

//   const payload = {
//     to: toPhone,
//     body: `Your parking ${purpose} OTP is ${otp}. Booking ID: ${String(bookingId).slice(-6)}. Valid for 10 minutes.`,
//   };

//   if (TWILIO_MESSAGING_SERVICE_SID || TWILIO_FROM_NUMBER) {
//     if (TWILIO_MESSAGING_SERVICE_SID) {
//       payload.messagingServiceSid = TWILIO_MESSAGING_SERVICE_SID;
//     } else {
//       payload.from = TWILIO_FROM_NUMBER;
//     }

//     const message = await twilioClient.messages.create(payload);
//     return {
//       sid: message.sid,
//       to: message.to,
//       status: message.status,
//       channel: 'messages',
//     };
//   }

//   if (TWILIO_VERIFY_SID) {
//     const verification = await twilioClient.verify.v2
//       .services(TWILIO_VERIFY_SID)
//       .verifications.create({
//         to: toPhone,
//         channel: 'sms',
//       });

//     return {
//       sid: verification.sid,
//       to: verification.to,
//       status: verification.status,
//       channel: 'verify',
//       usesTwilioCode: true,
//     };
//   }

//   throw new Error(
//     'Twilio sender is not configured (set TWILIO_PHONE_NUMBER or TWILIO_MESSAGING_SERVICE_SID) and TWILIO_VERIFY_SERVICE_SID not available'
//   );
// };

const sendBookingOtpSms = async ({ to, otp }) => {
  const phone = normalizePhoneNumber(to);

  if (!phone) {
    throw new Error("Invalid phone number");
  }

  return await sendBulkSms(phone, otp);
};

const verifyTwilioCode = async ({ to, code }) => {
  if (!twilioClient || !TWILIO_VERIFY_SID) {
    throw new Error('Twilio Verify is not configured on server');
  }
  const toPhone = normalizePhoneNumber(to);
  if (!toPhone) throw new Error('Valid phone is required to verify OTP');

  const verificationCheck = await twilioClient.verify.v2
    .services(TWILIO_VERIFY_SID)
    .verificationChecks.create({
      to: toPhone,
      code: String(code || '').trim(),
    });

  return verificationCheck.status === 'approved';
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
      vehicleNumber,
      vehicleType,
      vehicleModel,
      chassisNumber,
      autoGenerateOtp = false,
    } = req.body;

    if (!parkingSpaceId || !customerName || !mobileNumber || !startTime || !endTime) {
      return res
        .status(400)
        .json({ message: 'parkingSpaceId, customerName, mobileNumber, startTime and endTime are required' });
    }

    const parkingSpace = await ParkingSpace.findById(parkingSpaceId);
    if (!parkingSpace) return res.status(404).json({ message: 'Parking space not found' });

    if (!parkingSpace.owner || parkingSpace.owner.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'Not authorized to create walk-in booking for this parking space' });
    }

    // const pricePerHour = parkingSpace.priceParking ?? parkingSpace.pricePerHour;
    const pricePerHour = Number(
  parkingSpace.pricePerHour ?? parkingSpace.priceParking
);
    if (!pricePerHour) {
      return res.status(400).json({ message: 'Parking price is not configured for this space' });
    }

    const parsedStart = new Date(startTime);
    const parsedEnd = new Date(endTime);

    if (isNaN(parsedStart) || isNaN(parsedEnd)) {
      return res.status(400).json({ message: 'Invalid startTime or endTime' });
    }
    if (parsedEnd.getTime() <= parsedStart.getTime()) {
      return res.status(400).json({ message: 'endTime must be after startTime' });
    }

    const overlappingStatuses = ['pending', 'accepted', 'confirmed', 'active'];
    const overlappingCount = await Booking.countDocuments({
      parkingSpace: parkingSpace._id,
      startTime: { $lt: parsedEnd },
      endTime: { $gt: parsedStart },
      status: { $in: overlappingStatuses },
      paymentStatus: "paid",
    });

    const totalSpots = Number(parkingSpace.totalSpots ?? 1);
    if (overlappingCount >= totalSpots) {
      return res.status(400).json({ message: 'No slots available for the selected time interval' });
    }

    const customer = await ensureWalkInCustomer({ customerName, mobileNumber });

const durationMs = parsedEnd.getTime() - parsedStart.getTime();

const hours = Math.max(
  1,
  Math.ceil(durationMs / (1000 * 60 * 60))
);

const totalPrice = hours * pricePerHour;

    const booking = new Booking({
      user: customer._id,
      parkingSpace: parkingSpace._id,
      startTime: parsedStart,
      endTime: parsedEnd,
      totalPrice,
      pricePerHour,
      vehicleNumber,
      customerName: String(customerName).trim(),
      vehicleType,
      vehicleModel,
      contactNumber: String(mobileNumber).trim(),
      chassisNumber,
      providerId: parkingSpace.owner,
      status: 'pending',
      paymentStatus: 'pending',
      bookingType:"walkin",
      overdueFinePaid: false,
      sessionEndAt: parsedEnd,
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
      await BookedSlot.create({
        user: customer._id,
        parkingSpace: parkingSpace._id,
        booking: booking._id,
        startTime: parsedStart,
        endTime: parsedEnd,
      });
    } catch (errBs) {
      console.warn('[createSellerWalkInBooking] failed to create BookedSlot', errBs);
    }

    try {
      if (global.io) {
        const populated = await Booking.findById(booking._id).populate('parkingSpace').populate('user', 'name email');
        global.io.emit('booking-created', { booking: populated });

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
      paymentRequired: true,
      nextStep: 'Complete payment, then call checkin-otp/send',
      checkinOtp: generatedOtp
        && smsDelivery?.channel !== 'verify'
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
      status: { $in: ["pending", "accepted", "confirmed"] }
    });

    for (const booking of bookings) {
        if (booking.status === "cancelled") continue;
      booking.status = "cancelled";
      booking.cancelledAt = new Date();

      await booking.save();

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

    // find this provider's spaces
    const spaces = await ParkingSpace.find({ owner: providerId }).select('_id');
    if (!spaces.length) {
      return res.status(200).json({ bookings: [] });
    }

    const spaceIds = spaces.map((s) => s._id);

    // populate the *title* from ParkingSpace (schema uses 'title')
    const bookings = await Booking.find({ parkingSpace: { $in: spaceIds } })
      .populate('user', 'name email contactNumber')
      .populate('parkingSpace', 'title address') // << title (NOT name)
      .sort('-startTime')
      .lean();

    // Shape to add flat fields for the frontend
    const shaped = bookings.map((b) => {
      const addr = b?.parkingSpace?.address || {};
      const parkingSpaceAddress = [addr.street, addr.city, addr.state, addr.zipCode, addr.country]
        .filter(Boolean)
        .join(', ');

      return {
        ...b,
        parkingSpaceTitle: b?.parkingSpace?.title || null,
        parkingSpaceAddress: parkingSpaceAddress || null,
      };
    });
    if (global.io) {
      global.io.to(`provider-${providerId}`).emit("provider-bookings", {
        bookings: shaped
      });
    }
    return res.status(200).json({ bookings: shaped });
  } catch (err) {
    console.error('getProviderBookings error', err);
    res.status(500).json({ message: 'Failed to fetch provider bookings', error: err.message });
  }
};

export const updateBookingStatus = async (req, res) => {
  try {
    const { status } = req.body;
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

    await booking.save();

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
          const body = `Your booking has been ${status}.`;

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

    let razorpayRefund = null;

    try {
      if (
        booking.paymentMethod === "razorpay" &&
        booking.paymentStatus === "paid" &&
        booking.paymentId &&
        refundAmount > 0
      ) {
        console.log("🔁 Refund Start:", {
          paymentId: booking.paymentId,
          refundAmount,
        });

        // 🔥 Razorpay API (same as Postman)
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

        console.log("✅ Refund Success:", razorpayRefund.id);
      }
    } catch (err) {
      console.error("❌ FULL REFUND ERROR:", err?.response?.data || err);

      booking.refund = {
        percent: refundPercent,
        amount: refundAmount,
        razorpayRefundId: null,
        status: "failed",
        processedAt: new Date(),
        refundedBy: requesterId,
      };

      await booking.save();

      return res.status(500).json({
        message: "Refund failed",
        error: err?.response?.data || err.message,
      });
    }

    // ✅ update booking
    booking.status = "cancelled";
    booking.cancelledAt = new Date();
    booking.cancelledBy = requesterId;

    booking.refund = {
      percent: refundPercent,
      amount: refundAmount,
      razorpayRefundId: razorpayRefund?.id || null,
      status: razorpayRefund ? razorpayRefund.status : "failed",
      processedAt: new Date(),
      refundedBy: requesterId,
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
      message: "Booking cancelled & refund processed",
      refund: booking.refund,
    });

  } catch (err) {
    console.error("deleteById error:", err);

    return res.status(500).json({
      message: "Failed to cancel booking",
      error: err.message,
    });
  }
};

/**
 * Generate OTP
 */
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

/**
 * Decrement parking available spots atomically
 */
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

/**
 * Verify primary OTP (provider verifies check-in)
 */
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

/**
 * Verify second OTP (provider verifies checkout)
 */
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

    // if (booking.secondOtpProvider === 'twilio_verify') {
    //   let phone = booking.secondOtpPhone || booking.contactNumber || '';
    //   if (!phone && booking.user?._id) {
    //     const customer = await ParkFinderSecondUser.findById(booking.user._id).select('phone');
    //     phone = customer?.phone || '';
    //   }
    //   const approved = await verifyTwilioCode({ to: phone, code: otp });
    //   if (!approved) return res.status(400).json({ message: 'Invalid OTP' });
    // } else {
    //   // if (!booking.secondOtp || !booking.secondOtpExpires)
    //   if(!booking.secondOtp )
        
    //     return res.status(400).json({ message: 'Second OTP not generated for this booking' });
    //   // if (new Date(booking.secondOtpExpires) < new Date())
    //   //   return res.status(400).json({ message: 'Second OTP expired' });
    //   if (booking.secondOtp.toString().trim() !== otp) return res.status(400).json({ message: 'Invalid OTP' });
    // }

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

/**
 * Extend booking by hours
 */
export const extendBooking = async (req, res) => {
  try {
    const bookingId = req.params.id;
    const hoursToAdd = Number(req.body.hours ?? 1);
    if (!mongoose.Types.ObjectId.isValid(bookingId)) return res.status(400).json({ message: 'Invalid booking id' });

    const booking = await Booking.findById(bookingId);
    if (!booking) return res.status(404).json({ message: 'Booking not found' });

    const currentEnd = booking.endTime ? new Date(booking.endTime) : new Date();
    const newEnd = new Date(currentEnd.getTime() + hoursToAdd * 60 * 60 * 1000);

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

    return res.status(200).json(booking);
  } catch (error) {
    console.error('extendBooking error', error);
    return res.status(500).json({ message: 'Server error', error: error.message });
  }
};

// import cron from 'node-cron';
// import Booking from './models/Booking.js';
// import UserToken from './models/UserToken.js';
// import NotificationService from './service/NotificationService.js';

// // Helper: send notification to all tokens for user, skip invalid
// const sendNotificationToUser = async (booking, minutesBefore) => {
//   if (!booking.user) return;

//   try {
//     console.log(`[Reminder] Preparing to send ${minutesBefore}-min reminder for booking ${booking._id}`);

//     const tokens = (await UserToken.find({ userId: booking.user }).select('token -_id'))
//       .map(t => t.token)
//       .filter(Boolean);

//     console.log(`[Reminder] Found ${tokens.length} tokens for user ${booking.user}`);

//     if (!tokens.length) return;

//     const title = 'Parking time ending soon';
//     const body = `Your parking session will end in ${minutesBefore} minutes. Consider extending if needed.`;

//     // Send individually so that failure of one token doesn't stop others
//     for (const token of tokens) {
//       try {
//         console.log(`[Reminder] Sending notification to token: ${token}`);
//         await NotificationService.sendToDevice(token, title, body);
//         console.log(`[Reminder] Notification sent successfully to ${token}`);
//       } catch (err) {
//         if (err.code === 'messaging/registration-token-not-registered') {
//           console.warn(`[Reminder] Invalid FCM token skipped: ${token}`);
//         } else {
//           console.error(`[Reminder] FCM error for token ${token}`, err);
//         }
//       }
//     }

//     console.log(`[Reminder] Completed sending ${minutesBefore}-min reminder for booking ${booking._id}`);
//   } catch (err) {
//     console.error('[Reminder] Failed to send notification', err);
//   }
// };

// // Main cron job function
// export const startBookingReminderCron = () => {
//   console.log('Booking reminder cron started...');

//   // Run every minute
//   cron.schedule('* * * * *', async () => {
//     console.log(`[Cron] Running booking reminder check at ${new Date().toISOString()}`);
//     try {
//       const now = new Date();
//       const bookings = await Booking.find({
//         endTime: { $gte: now }
//       }).populate('user', 'name email');

//       console.log(`[Cron] Found ${bookings.length} bookings with endTime in the future`);

//       bookings.forEach(booking => {
//         console.log(`[Cron] Booking ${booking._id} status: ${booking.status}, paymentStatus: ${booking.paymentStatus}`);

//         const endTs = new Date(booking.endTime).getTime();
//         const remainingMs = endTs - now.getTime();
//         const remainingMinutes = Math.ceil(remainingMs / (1000 * 60));

//         console.log(`[Cron] Booking ${booking._id} ends in ${remainingMinutes} minutes`);

//         const reminderMinutes = [50, 25, 20, 10, 5]; // minutes before end
//         reminderMinutes.forEach(minutes => {
//           const delayMs = remainingMs - minutes * 60 * 1000;

//           if (delayMs <= 0 && delayMs > -60 * 1000) {
//             console.log(`[Cron] Triggering ${minutes}-min reminder for booking ${booking._id}`);
//             sendNotificationToUser(booking, minutes);
//           }
//         });
//       });
//     } catch (err) {
//       console.error('[Cron] Error fetching bookings', err);
//     }
//   });
// };




// const sendNotificationToUser = async (booking, minutesBefore) => {
//   if (!booking.user) return;

//   try {
//     console.log(`[Reminder] Preparing to send ${minutesBefore}-min reminder for booking ${booking._id}`);

//     const tokens = (await UserToken.find({ userId: booking.user }).select('token -_id'))
//       .map(t => t.token)
//       .filter(Boolean);

//     console.log(`[Reminder] Found ${tokens.length} tokens for user ${booking.user}`);

//     if (!tokens.length) return;

//     const title = 'Parking time ending soon';
//     const body = `Your parking session will end in ${minutesBefore} minutes. Consider extending if needed.`;

//     for (const token of tokens) {
//       try {
//         console.log(`[Reminder] Sending notification to token: ${token}`);

//         await NotificationService.sendToDevice(token, title, body);

//         console.log(`[Reminder] Notification sent successfully to ${token}`);

//       } catch (err) {

//         if (err.code === 'messaging/registration-token-not-registered') {
//           console.warn(`[Reminder] Invalid FCM token skipped: ${token}`);
//         } else {
//           console.error(`[Reminder] FCM error for token ${token}`, err);
//         }

//       }
//     }

//     console.log(`[Reminder] Completed sending ${minutesBefore}-min reminder for booking ${booking._id}`);

//   } catch (err) {
//     console.error('[Reminder] Failed to send notification', err);
//   }
// };

import cron from 'node-cron';
import Booking from './models/Booking.js';
import UserToken from './models/UserToken.js';
import NotificationService from './service/NotificationService.js';


export const sendNotificationToUser = async (booking, title, body) => {
  if (!booking.user) return;

  try {
    const userId = booking.user?._id || booking.user;

    const tokens = (await UserToken.find({ userId }).select('token -_id'))
      .map(t => t.token)
      .filter(Boolean);

    if (!tokens.length) return;

    for (const token of tokens) {
      try {
        await NotificationService.sendToDevice(token, title, body);
      } catch (err) {
        if (err.code === 'messaging/registration-token-not-registered') {
          console.warn(`Invalid token removed: ${token}`);

          // ✅ optional: delete invalid token
          await UserToken.deleteOne({ token });
        } else {
          console.error('FCM error:', err);
        }
      }
    }
  } catch (err) {
    console.error('Notification error', err);
  }
};

// Main cron job function
export const startBookingReminderCron = () => {

  console.log('Booking reminder cron started...');

  cron.schedule('* * * * *', async () => {

    console.log(`[Cron] Running booking reminder check at ${new Date().toISOString()}`);

    try {

      const now = new Date();

      const bookings = await Booking.find({
        status: { $in: ['accepted', 'active', 'overdue'] }
      }).populate('user', 'name email');

      for (const booking of bookings) {

        // 🔥 NEVER TOUCH if fine already paid
        if (booking.overdueFinePaid === true) {
          continue;
        }
        // ✅ skip invalid
        if (!booking.startTime || !booking.endTime) continue;

        // =========================
        // ✅ PASS BOOKING FLOW
        // =========================
        if (booking.isPass && booking.status !== "completed" && booking.status !== "cancelled") {

          const startTs = new Date(booking.startTime).getTime();
          const endTs = new Date(booking.passEnd || booking.endTime).getTime();

          // ✅ ACTIVATE PASS
          if (
            booking.paymentStatus === "paid" &&
            booking.status === "accepted" &&
            now.getTime() >= startTs
          ) {
            booking.status = "active";
            await booking.save();

            console.log(`[Cron] Pass activated: ${booking._id}`);
          }

          // ✅ COMPLETE PASS
          if (
            booking.status === "active" &&
            now.getTime() >= endTs
          ) {
            booking.status = "completed";
            booking.completedAt = new Date();
            await booking.save();

            console.log(`[Cron] Pass completed: ${booking._id}`);
          }

          continue;
        }

        const startTs = new Date(booking.startTime).getTime();
        const endTs = new Date(booking.sessionEndAt || booking.endTime).getTime();

        if (isNaN(startTs) || isNaN(endTs)) continue;

        const startRemaining = Math.ceil((startTs - now.getTime()) / 60000);
        const endRemaining = Math.ceil((endTs - now.getTime()) / 60000);

        console.log(`[Cron] Booking ${booking._id} start in ${startRemaining} min, end in ${endRemaining} min`);

        // 🚫 prevent re-processing
        if (booking.status === "cancelled" || booking.status === "completed") continue;

        // =========================
        // ✅ CHECK-IN REMINDER
        // =========================
        if (startRemaining <= 5 && startRemaining > 3 && !booking.checkinReminderSent) {
          await sendNotificationToUser(
            booking,
            "Check-in Reminder",
            "Your parking starts in 5 minutes."
          );

          booking.checkinReminderSent = true;
          await booking.save();
        }

        // =========================
        // ✅ AUTO CANCEL (NO CHECK-IN)
        // =========================

        if (booking.paymentStatus === "paid" && booking.status === "accepted" && !booking.startedAt) {
          if (endRemaining <= 0) {

            booking.status = "cancelled";
            booking.cancelledAt = new Date();

            await booking.save();

            console.log(`[Cron] Auto cancelled (no check-in): ${booking._id}`);

            await sendNotificationToUser(
              booking,
              "Booking Cancelled",
              "You did not check-in on time."
            );

            continue;
          }
        }

        // =========================
        // ✅ CHECKOUT REMINDER
        // =========================
        const durationMinutes = Math.ceil((endTs - startTs) / 60000);

        let reminderTime = 10;
        if (durationMinutes >= 60) reminderTime = 30;

        if (endRemaining <= reminderTime && endRemaining > reminderTime - 2 && !booking.checkoutReminderSent) {
          await sendNotificationToUser(
            booking,
            "Checkout Reminder",
            `Your parking will end in ${reminderTime} minutes.`
          );

          booking.checkoutReminderSent = true;
          await booking.save();
        }

        // =========================
        // ✅ MARK OVERDUE
        // =========================
        if (endRemaining <= 0) {

          const fresh = await Booking.findById(booking._id);
          if (!fresh) continue;

          // ✅ ONLY go inside if fine NOT paid
          if (
            fresh.status === "active" &&
            fresh.overdueFinePaid === false
          ) {
            fresh.status = "overdue";
            await fresh.save();

            console.log("Marked overdue:", fresh._id);
          }

        }
        // =========================
        // ✅ OVERDUE REMINDER
        // =========================
        if (booking.status === "overdue" && booking.overdueStartAt && !booking.overdueFinePaid) {
          const overdueMinutes = Math.floor(
            (now.getTime() - new Date(booking.overdueStartAt).getTime()) / 60000
          );

          if (overdueMinutes >= 5 && !booking.overdueReminderSent) {
            await sendNotificationToUser(
              booking,
              "Overdue Alert",
              "Your booking is overdue. Pay now to avoid additional fine."
            );

            booking.overdueReminderSent = true;
            await booking.save();
          }
        }

      }

    } catch (err) {
      console.error("[Cron] Error", err);
    }

  });

};
