// Overdue-booking management: a booking left 'overdue' (checked in, past its
// scheduled end, never checked out) occupies its slot INDEFINITELY, because
// the real-world constraint is the car — it is still physically parked,
// whatever the database row says. There is deliberately no automatic
// resolution for this (an earlier attempt to auto-complete these after 24h
// was reverted: freeing the slot in the DB would lie about the real world
// and risk double-booking a space that's still physically full). Instead,
// this gives the seller/admin visibility into what's stuck, and a single
// explicit action to resolve one once a human has actually confirmed the car
// left — force-checkout is never automatic.
import Booking from '../models/Booking.js';
import ParkingSpace from '../models/ParkingSpace.js';
import { StatePricing } from '../models/statePricing.model.js';
import { AuditLog } from '../models/AuditLog.js';
import { calculateFee } from '../routes/payment.routes.js';
import { getAvailability } from '../services/availabilityService.js';
import { sendNotificationToUser } from '../helpers/notification.helper.js';
import { deleteBookingChatForBooking } from '../services/bookingChat.service.js';
import { logger } from '../utils/logger.js';

async function estimateLateFee(booking) {
  const state = booking?.parkingSpace?.address?.state;
  let config = state ? await StatePricing.findOne({ state }) : null;
  if (!config) config = await StatePricing.findOne();
  return calculateFee(config?.lateFee);
}

// GET /api/booking/overdue — sellers see their own spaces' overdue bookings;
// super admins see all of them. Same "provider scopes to their own spaces,
// no separate role-check needed" pattern as getProviderBookings.
export const getOverdueBookings = async (req, res) => {
  try {
    let spaceFilter = {};
    if (!req.user.isSuperAdmin) {
      const spaces = await ParkingSpace.find({ owner: req.user._id }).select('_id');
      if (!spaces.length) return res.status(200).json({ bookings: [] });
      spaceFilter = { parkingSpace: { $in: spaces.map((s) => s._id) } };
    }

    const overdue = await Booking.find({ ...spaceFilter, status: 'overdue' })
      .populate('parkingSpace', 'title address')
      .populate('user', 'name email phone')
      .sort('-sessionEndAt');

    const now = Date.now();
    const bookings = await Promise.all(
      overdue.map(async (b) => {
        const effectiveEnd = b.sessionEndAt || b.endTime;
        const overdueMs = effectiveEnd ? Math.max(0, now - new Date(effectiveEnd).getTime()) : 0;
        const estimatedFine = await estimateLateFee(b);
        return {
          bookingId: b._id,
          parkingSpace: b.parkingSpace,
          user: b.user,
          vehicleNumber: b.vehicleNumber,
          vehicleType: b.vehicleType,
          startedAt: b.startedAt,
          scheduledEnd: effectiveEnd,
          overdueHours: Number((overdueMs / (60 * 60 * 1000)).toFixed(1)),
          overdueFinePaid: b.overdueFinePaid,
          estimatedFine: estimatedFine.finalAmount,
        };
      })
    );

    return res.status(200).json({ bookings });
  } catch (error) {
    logger.error('[getOverdueBookings] error', error);
    return res.status(500).json({ message: 'Failed to load overdue bookings', error: error.message });
  }
};

// POST /api/booking/:id/force-checkout — an explicit, human-confirmed
// "the car has actually left" action. Never automatic. Records the
// outstanding late fee on the booking (does not collect payment for it —
// that's the existing /payment/charge-fee + /payment/create-fine-qr flow;
// this only closes the booking out once checkout is confirmed some other
// way, e.g. the seller saw the car leave).
export const forceCheckoutBooking = async (req, res) => {
  try {
    const booking = await Booking.findById(req.params.id).populate('parkingSpace');
    if (!booking) return res.status(404).json({ message: 'Booking not found' });

    if (!req.user.isSuperAdmin) {
      if (!booking.parkingSpace || booking.parkingSpace.owner?.toString() !== req.user._id.toString()) {
        return res.status(403).json({ message: 'Not authorized for this booking' });
      }
    }

    if (booking.status !== 'overdue') {
      return res.status(400).json({ message: `Booking is not overdue (status: '${booking.status}')` });
    }

    const previousState = { status: booking.status, lateFee: booking.lateFee };

    if (!booking.overdueFinePaid) {
      const fee = await estimateLateFee(booking);
      booking.lateFee = fee.finalAmount;
      booking.totalPrice = (booking.totalPrice || 0) + fee.finalAmount;
    }

    booking.status = 'completed';
    booking.completedAt = new Date();
    if (!booking.endTime) booking.endTime = booking.completedAt;
    await booking.save();

    try {
      await AuditLog.create({
        entityType: 'booking',
        entityId: booking._id,
        action: 'force_checkout',
        previousState,
        newState: { status: booking.status, lateFee: booking.lateFee },
        performedBy: req.user._id,
        source: 'api',
      });
    } catch (auditErr) {
      logger.warn('[forceCheckoutBooking] AuditLog failed', auditErr);
    }

    await sendNotificationToUser(
      booking,
      'Booking Closed',
      'Your overdue parking session has been closed out by the parking operator.'
    );

    try {
      await deleteBookingChatForBooking({ bookingId: booking._id, io: global.io });
    } catch (chatErr) {
      logger.warn('[forceCheckoutBooking] chat cleanup failed', chatErr);
    }

    const populated = await Booking.findById(booking._id).populate('parkingSpace').populate('user', 'name email');
    if (global.io) {
      global.io.emit('booking-updated', { booking: populated });
      if (booking.user) global.io.to(`user-${booking.user}`).emit('booking-updated', { booking: populated });
      if (booking.providerId) {
        global.io.to(`provider-${booking.providerId}`).emit('provider-bookings', { booking: populated, type: 'updated' });
      }
      try {
        const avail = await getAvailability(booking.parkingSpace, { vehicleType: booking.vehicleType });
        global.io.emit('parking-updated', {
          parkingId: booking.parkingSpace._id.toString(),
          availableSpots: avail ? avail.available : undefined,
        });
      } catch (availErr) {
        logger.warn('[forceCheckoutBooking] availability emit failed', availErr);
      }
    }

    return res.status(200).json({ message: 'Booking checked out', booking: populated });
  } catch (error) {
    logger.error('[forceCheckoutBooking] error', error);
    return res.status(500).json({ message: 'Failed to force checkout', error: error.message });
  }
};
