// backend/services/slot.service.js
// Physical slot occupancy, assignment and the seller/operator control panel.
//
// Capacity ("how many vehicles fit") is still decided by availabilityService.
// This layer only decides WHICH slot a vehicle gets. Every function that
// assigns or changes a slot must run inside the per-space, per-vehicle-type
// lock `lock:parking:<spaceId>:<vehicleType>` — the same lock holdSlot and
// layout publishing use — so two requests can never pick the same slot.
import mongoose from 'mongoose';
import Booking from '../models/Booking.js';
import ParkingSpace from '../models/ParkingSpace.js';
import { Reservation } from '../models/Reservation.js';
import { ParkingSlot } from '../models/ParkingSlot.js';
import { SlotBlock } from '../models/SlotBlock.js';
import { AuditLog } from '../models/AuditLog.js';
import { withLock } from './lockService.js';

const fail = (status, message, code, details) => {
  const e = new Error(message);
  e.status = status;
  if (code) e.code = code;
  if (details) e.details = details;
  return e;
};

export const CLAIM_TTL_MS = 2 * 60 * 1000;
const OPEN_ENDED_MS = 12 * 60 * 60 * 1000; // window used for pay-on-exit walk-ins
const LIVE_BOOKING_STATUSES = ['pending', 'accepted', 'confirmed', 'active', 'overdue'];

export const lockKeyFor = (spaceId, vehicleType) => `lock:parking:${spaceId}:${vehicleType}`;

export const slotsEnabled = (space) => !!space && !!space.slotMode && space.slotMode !== 'none';

export const toBookingSlot = (slot) =>
  slot ? { slotId: slot._id, code: slot.code, label: slot.label, levelName: slot.levelName } : undefined;

const windowOf = (b) => {
  const start = b.startTime ? new Date(b.startTime) : new Date();
  const end = b.endTime ? new Date(b.endTime) : new Date(Math.max(Date.now(), start.getTime()) + OPEN_ENDED_MS);
  return { start, end };
};

/** Booking filter: holds the slot at some point inside [start, end). */
const bookingOverlap = (start, end) => ({
  status: { $in: LIVE_BOOKING_STATUSES },
  $or: [
    { status: 'overdue' }, // vehicle still parked whatever the clock says
    { endTime: null, status: { $in: ['active', 'pending'] } }, // pay-on-exit walk-ins
    { startTime: { $lt: end }, endTime: { $gt: start } },
  ],
});

/**
 * Which slots are busy in [start, end)? Returns Map<slotId, {type, ...}>.
 * Includes bookings, live holds/claims and seller blocks.
 */
export const busySlots = async (spaceId, start, end, { excludeBookingId, excludeReservationId } = {}) => {
  const now = new Date();
  const [bookings, holds, blocks] = await Promise.all([
    Booking.find({
      parkingSpace: spaceId,
      'slot.slotId': { $ne: null },
      ...(excludeBookingId ? { _id: { $ne: excludeBookingId } } : {}),
      ...bookingOverlap(start, end),
    })
      .select('slot status startTime endTime')
      .lean(),
    Reservation.find({
      parkingSpace: spaceId,
      'slot.slotId': { $ne: null },
      ...(excludeReservationId ? { _id: { $ne: excludeReservationId } } : {}),
      // 'confirmed' covers the moment between a hold being consumed and its
      // booking being saved (expiresAt keeps this short-lived).
      status: { $in: ['held_soft', 'held_hard', 'slot_claim', 'confirmed'] },
      expiresAt: { $gt: now },
      startTime: { $lt: end },
      endTime: { $gt: start },
    })
      .select('slot')
      .lean(),
    SlotBlock.find({ parkingSpace: spaceId, start: { $lt: end }, end: { $gt: start } }).select('slot').lean(),
  ]);

  const busy = new Map();
  blocks.forEach((b) => busy.set(String(b.slot), { type: 'blocked' }));
  holds.forEach((h) => { if (!busy.has(String(h.slot.slotId))) busy.set(String(h.slot.slotId), { type: 'held' }); });
  bookings.forEach((b) => busy.set(String(b.slot.slotId), { type: 'booked', status: b.status }));
  return busy;
};

/**
 * Pick a slot for [start, end). Must be called inside the vehicle-type lock.
 * - requestedSlotId honoured when allowed (manual mode, or seller/operator)
 * - otherwise lowest level, then lowest code
 * Returns null when the space doesn't use slots.
 */
export const pickSlot = async ({ space, vehicleType, start, end, requestedSlotId, allowRequest = true, excludeBookingId }) => {
  if (!slotsEnabled(space)) return null;

  const busy = await busySlots(space._id, start, end, { excludeBookingId });

  if (requestedSlotId && allowRequest) {
    if (!mongoose.isValidObjectId(requestedSlotId)) throw fail(400, 'Invalid slot', 'SLOT_INVALID');
    const slot = await ParkingSlot.findOne({ _id: requestedSlotId, parkingSpace: space._id, isActive: true }).lean();
    if (!slot) throw fail(400, 'That slot does not exist in this parking', 'SLOT_INVALID');
    if (slot.vehicleType !== vehicleType) throw fail(400, `Slot ${slot.label} is not for this vehicle type`, 'SLOT_WRONG_TYPE');
    if (busy.has(String(slot._id))) {
      throw fail(409, `Slot ${slot.label} was just taken. Please pick another slot.`, 'SLOT_TAKEN');
    }
    return slot;
  }

  const candidates = await ParkingSlot.find({ parkingSpace: space._id, isActive: true, vehicleType })
    .sort({ levelOrder: 1, code: 1 })
    .lean();
  if (!candidates.length) return null; // layout has no slots of this type — fall back to count-only
  const free = candidates.find((s) => !busy.has(String(s._id)));
  if (!free) throw fail(409, 'No parking slot is free for this time', 'SLOT_NONE_FREE');
  return free;
};

/**
 * Pick a slot and hold it with a short-lived claim so it stays reserved until
 * the caller saves its booking (call confirmClaim afterwards). Locked.
 */
export const claimSlot = async ({ space, vehicleType, start, end, requestedSlotId, allowRequest, userId }) => {
  if (!slotsEnabled(space)) return { slot: null, claim: null };
  return withLock(lockKeyFor(space._id, vehicleType), 5000, async () => {
    const slot = await pickSlot({ space, vehicleType, start, end, requestedSlotId, allowRequest });
    if (!slot) return { slot: null, claim: null };
    const claim = await Reservation.create({
      user: userId,
      parkingSpace: space._id,
      vehicleType,
      startTime: start,
      endTime: end,
      status: 'slot_claim',
      expiresAt: new Date(Date.now() + CLAIM_TTL_MS),
      slot: toBookingSlot(slot),
    });
    return { slot, claim };
  });
};

export const confirmClaim = async (claim, bookingId) => {
  if (!claim) return;
  await Reservation.updateOne({ _id: claim._id }, { $set: { status: 'confirmed', bookingId } }).catch(() => {});
};

export const releaseClaim = async (claim) => {
  if (!claim) return;
  await Reservation.updateOne({ _id: claim._id, status: 'slot_claim' }, { $set: { status: 'released' } }).catch(() => {});
};

// ─── Read models ─────────────────────────────────────────────────────────────

const activeSlots = (spaceId) =>
  ParkingSlot.find({ parkingSpace: spaceId, isActive: true })
    .select('key levelId levelName levelOrder groupId index label code vehicleType tags')
    .sort({ levelOrder: 1, code: 1 })
    .lean();

/** Buyer view: free / taken for a window. No personal data. */
export const getAvailabilityMap = async ({ spaceId, start, end, vehicleType }) => {
  const space = await ParkingSpace.findById(spaceId).select('slotMode isDeleted').lean();
  if (!space || space.isDeleted) throw fail(404, 'Parking space not found');
  if (!slotsEnabled(space)) return { slotMode: 'none', slots: [] };
  if (!(start < end)) throw fail(400, 'Invalid time range');
  const [slots, busy] = await Promise.all([activeSlots(space._id), busySlots(space._id, start, end)]);
  return {
    slotMode: space.slotMode,
    slots: slots.map((s) => ({
      id: s._id,
      key: s.key,
      code: s.code,
      label: s.label,
      levelId: s.levelId,
      levelName: s.levelName,
      vehicleType: s.vehicleType,
      tags: s.tags,
      status: vehicleType && s.vehicleType !== vehicleType ? 'other' : busy.has(String(s._id)) ? 'taken' : 'free',
    })),
  };
};

const bookingInfo = (b) => ({
  bookingId: b._id,
  customerName: b.customerName || b.user?.name || null,
  vehicleNumber: b.vehicleNumber || null,
  contactNumber: b.contactNumber || null,
  vehicleType: b.vehicleType,
  vehicleModel: b.vehicleModel || '',
  status: b.status,
  bookingType: b.bookingType,
  paymentStatus: b.paymentStatus,
  startTime: b.startTime,
  endTime: b.endTime,
  isPass: !!b.isPass,
});

/** Seller/operator live map at one instant, with booking details. */
export const getLiveStatus = async ({ space, at }) => {
  const t = at && !isNaN(new Date(at)) ? new Date(at) : new Date();
  const tEnd = new Date(t.getTime() + 60 * 1000);
  const soon = new Date(t.getTime() + 60 * 60 * 1000);

  const [slots, bookings, blocks, upcoming] = await Promise.all([
    activeSlots(space._id),
    Booking.find({ parkingSpace: space._id, 'slot.slotId': { $ne: null }, ...bookingOverlap(t, tEnd) })
      .populate('user', 'name')
      .lean(),
    SlotBlock.find({ parkingSpace: space._id, start: { $lt: tEnd }, end: { $gt: t } }).lean(),
    Booking.find({
      parkingSpace: space._id,
      'slot.slotId': { $ne: null },
      status: { $in: ['accepted', 'confirmed', 'pending'] },
      startTime: { $gte: tEnd, $lt: soon },
    })
      .populate('user', 'name')
      .lean(),
  ]);

  const bySlot = new Map();
  bookings.forEach((b) => bySlot.set(String(b.slot.slotId), b));
  const blockBySlot = new Map(blocks.map((b) => [String(b.slot), b]));
  const soonBySlot = new Map();
  upcoming.forEach((b) => { if (!soonBySlot.has(String(b.slot.slotId))) soonBySlot.set(String(b.slot.slotId), b); });

  const unassigned = await Booking.countDocuments({
    parkingSpace: space._id,
    'slot.slotId': null,
    ...bookingOverlap(t, tEnd),
  });

  const summary = { total: slots.length, free: 0, occupied: 0, overdue: 0, blocked: 0, arriving: 0 };
  const out = slots.map((s) => {
    const id = String(s._id);
    const b = bySlot.get(id);
    const block = blockBySlot.get(id);
    const next = soonBySlot.get(id);
    let status = 'free';
    if (block) status = 'blocked';
    else if (b) status = b.status === 'overdue' ? 'overdue' : b.status === 'active' ? 'occupied' : 'booked';
    else if (next) status = 'arriving';
    if (status === 'free') summary.free++;
    else if (status === 'blocked') summary.blocked++;
    else if (status === 'overdue') summary.overdue++;
    else if (status === 'arriving') { summary.arriving++; summary.free++; }
    else summary.occupied++;
    return {
      id: s._id,
      key: s.key,
      code: s.code,
      label: s.label,
      levelId: s.levelId,
      levelName: s.levelName,
      vehicleType: s.vehicleType,
      tags: s.tags,
      status,
      booking: b ? bookingInfo(b) : next ? bookingInfo(next) : null,
      block: block ? { id: block._id, start: block.start, end: block.end, reason: block.reason } : null,
    };
  });
  return { at: t, slotMode: space.slotMode, summary, unassignedBookings: unassigned, slots: out };
};

/** Timeline rows (one per slot) for a day. */
export const getTimeline = async ({ space, date }) => {
  const day = date && !isNaN(new Date(date)) ? new Date(date) : new Date();
  const start = new Date(day); start.setHours(0, 0, 0, 0);
  const end = new Date(start.getTime() + 24 * 60 * 60 * 1000);

  const [slots, bookings, blocks] = await Promise.all([
    activeSlots(space._id),
    Booking.find({ parkingSpace: space._id, 'slot.slotId': { $ne: null }, ...bookingOverlap(start, end) })
      .populate('user', 'name')
      .lean(),
    SlotBlock.find({ parkingSpace: space._id, start: { $lt: end }, end: { $gt: start } }).lean(),
  ]);

  const rows = new Map(slots.map((s) => [String(s._id), { ...s, id: s._id, bookings: [], blocks: [] }]));
  bookings.forEach((b) => {
    const row = rows.get(String(b.slot.slotId));
    if (row) row.bookings.push({ ...bookingInfo(b), ...windowOf(b) });
  });
  blocks.forEach((b) => {
    const row = rows.get(String(b.slot));
    if (row) row.blocks.push({ id: b._id, start: b.start, end: b.end, reason: b.reason });
  });
  return { dayStart: start, dayEnd: end, slots: [...rows.values()] };
};

// ─── Control actions ─────────────────────────────────────────────────────────

const getActiveSlot = async (space, slotId) => {
  if (!mongoose.isValidObjectId(slotId)) throw fail(400, 'Invalid slot', 'SLOT_INVALID');
  const slot = await ParkingSlot.findOne({ _id: slotId, parkingSpace: space._id, isActive: true }).lean();
  if (!slot) throw fail(404, 'Slot not found');
  return slot;
};

export const createBlock = async ({ space, slotId, start, end, reason, user }) => {
  const s = new Date(start);
  const e = new Date(end);
  if (isNaN(s) || isNaN(e) || e <= s) throw fail(400, 'Choose a valid time range');
  if (e.getTime() - s.getTime() > 366 * 24 * 60 * 60 * 1000) throw fail(400, 'A block can last at most one year');
  const slot = await getActiveSlot(space, slotId);

  return withLock(lockKeyFor(space._id, slot.vehicleType), 5000, async () => {
    const busy = await busySlots(space._id, s, e);
    const hit = busy.get(String(slot._id));
    if (hit && hit.type !== 'blocked') {
      throw fail(409, `Slot ${slot.label} has a booking or hold in that time. Move it first.`, 'SLOT_TAKEN');
    }
    const block = await SlotBlock.create({
      parkingSpace: space._id,
      slot: slot._id,
      vehicleType: slot.vehicleType,
      start: s,
      end: e,
      reason: reason ? String(reason).slice(0, 200) : null,
      createdBy: user?._id || null,
    });
    await AuditLog.create({
      entityType: 'parking', entityId: space._id, action: 'slot_blocked',
      newState: { slot: slot.code, start: s, end: e, reason: block.reason },
      performedBy: user?._id || null, source: 'api',
    }).catch(() => {});
    return { id: block._id, slotId: slot._id, start: s, end: e, reason: block.reason };
  });
};

export const deleteBlock = async ({ space, blockId, user }) => {
  if (!mongoose.isValidObjectId(blockId)) throw fail(400, 'Invalid block');
  const block = await SlotBlock.findOneAndDelete({ _id: blockId, parkingSpace: space._id });
  if (!block) throw fail(404, 'Block not found');
  await AuditLog.create({
    entityType: 'parking', entityId: space._id, action: 'slot_unblocked',
    previousState: { slot: block.slot, start: block.start, end: block.end },
    performedBy: user?._id || null, source: 'api',
  }).catch(() => {});
  return { message: 'Slot unblocked' };
};

/** Move a booking to another (free, same-type) slot. Explicit and validated. */
export const moveBookingSlot = async ({ bookingId, slotId, user }) => {
  if (!mongoose.isValidObjectId(bookingId)) throw fail(400, 'Invalid booking');
  const booking = await Booking.findById(bookingId);
  if (!booking) throw fail(404, 'Booking not found');
  const space = await ParkingSpace.findById(booking.parkingSpace);
  if (!space) throw fail(404, 'Parking space not found');
  const isAdmin = !!(user?.isAdmin || user?.isSuperAdmin);
  if (!isAdmin && space.owner?.toString() !== user?._id?.toString()) throw fail(403, 'Not authorized for this booking');
  if (!LIVE_BOOKING_STATUSES.includes(booking.status)) throw fail(400, `A ${booking.status} booking can't be moved`);
  if (!slotsEnabled(space)) throw fail(400, 'Slot assignment is turned off for this parking');

  const { start, end } = windowOf(booking);
  return withLock(lockKeyFor(space._id, booking.vehicleType), 5000, async () => {
    const target = await pickSlot({
      space,
      vehicleType: booking.vehicleType,
      start,
      end,
      requestedSlotId: slotId,
      allowRequest: true,
      excludeBookingId: booking._id,
    });
    if (!target) throw fail(400, 'No slot to move to');
    const previous = booking.slot?.code || null;
    booking.slot = toBookingSlot(target);
    await booking.save();
    await AuditLog.create({
      entityType: 'booking', entityId: booking._id, action: 'slot_moved',
      previousState: { slot: previous }, newState: { slot: target.code },
      performedBy: user?._id || null, source: 'api',
    }).catch(() => {});
    if (global.io) global.io.to(`seller-${space.owner}`).emit('slot-updated', { parkingSpaceId: space._id });
    return { bookingId: booking._id, slot: booking.slot };
  });
};
