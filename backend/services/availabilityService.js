// Single source of truth for "how many parking spots are free" — both for the
// number shown on a listing/detail card AND for the capacity gates that
// decide whether a new booking/hold/walk-in is allowed.
//
// Before this file existed, there were three independent hand-written copies
// of this logic (controllers/parking.js, controllers/booking.js,
// routes/payment.js) plus several more inline variants (partner.js, the
// booking capacity gates). They disagreed on what counted as "occupied" and,
// worse, several of them used a STORED counter field (ParkingSpace.availableSpots
// / availableVehicleSpots) as their starting point and then subtracted a LIVE
// occupancy count on top of it — double-counting the same bookings. That
// stored field also drifted permanently over time because almost nothing that
// decremented it ever incremented it back. That combination is exactly why
// a card could show "13/15" and a red "Full" badge at once, and why a real
// booking attempt could be rejected as full while the listing showed room.
//
// The fix: availability is ALWAYS derived live from capacity. Nothing here
// reads or writes ParkingSpace.availableSpots / availableVehicleSpots. Those
// fields stay in the schema (so nothing else that references them breaks) but
// are no longer the source of truth for how many spots are free — this
// function is.
import Booking from '../models/Booking.js';
import ParkingSpace from '../models/ParkingSpace.js';
import { Reservation } from '../models/Reservation.js';
import SystemConfig from '../models/SystemConfig.js';
import { SlotBlock } from '../models/SlotBlock.js';
import { getCapacity } from './inventoryService.js';

export const VEHICLE_TYPES = ['twoWheeler', 'fourWheeler', 'heavyWheeler'];

// Exported ONLY for unit testing (see __tests__/availabilityService.resolveReserve.test.js).
// Every existing internal caller still uses the unexported closure reference below —
// this named export is additive and changes no runtime behavior.
export { resolveReserve as __resolveReserveForTests };

function normalizeVehicleType(vehicleType) {
  return VEHICLE_TYPES.includes(vehicleType) ? vehicleType : null;
}

// The 10%-style walk-in reserve, resolved once here instead of in 5 separate
// hand-rolled copies. Per-space `walkInReservePercent` wins; falling back to
// the global SystemConfig default (10%, min 1 slot) when the space hasn't set
// its own. Only applies to the pre-booking number — walk-ins are meant to
// consume the reserve, so callers booking a walk-in should ignore `reserved`
// and use `availableForWalkIn` instead (see getAvailability below).
//
// `config` has THREE distinct states, and they are not interchangeable:
//   - undefined  -> caller never resolved SystemConfig; fetch it ourselves.
//   - null       -> caller already fetched SystemConfig and it doesn't exist.
//                   That is a valid, real state (see backend/scripts/seedSystemConfig.js
//                   for why an empty collection can still happen) — trust the
//                   caller's resolution, do NOT re-fetch.
//   - an object  -> caller already fetched it and it exists; use it as-is.
// The previous `if (!config)` check treated `null` and `undefined` as the same
// thing (both falsy), so a legitimately-resolved `null` — the exact case when
// SystemConfig hasn't been seeded — silently re-triggered a fresh
// SystemConfig.findOne() on every single call. getAvailabilityForSpaces() calls
// this once per space *and* once per vehicle type; for a 10-item search page
// that was ~30-40 redundant sequential queries for one HTTP request (measured:
// 44 total Mongo queries, 37 of them this exact call, ~2.4s of pure network
// round-trip time). Checking `=== undefined` instead of `!config` fixes that
// without changing what happens when config genuinely is null/empty — the
// `config ? ... : 10 / 1` fallback below is untouched.
export async function resolveReserve(parkingSpace, capacity, config) {
  if (capacity <= 1) return 0;
  let reservePercent = parkingSpace.walkInReservePercent;
  let minSlots = 1;
  if (reservePercent === null || reservePercent === undefined) {
    if (config === undefined) config = await SystemConfig.findOne();
    reservePercent = config ? config.globalWalkInReservePercent : 10;
    minSlots = config ? config.globalWalkInReserveMinSlots : 1;
  }
  if (reservePercent > 0) {
    return Math.max(minSlots, Math.ceil(capacity * (reservePercent / 100)));
  }
  return 0;
}

// The one definition of "this booking is occupying a spot":
//  - status 'overdue', unconditionally, no time window at all. The buyer
//    never checked out, so the car is PHYSICALLY still parked no matter how
//    stale the booking's own scheduled endTime is. This is not a bug to
//    "clean up" — an overdue booking occupies its slot indefinitely until a
//    human resolves it (see controllers/overdue.js), because the real-world
//    constraint is the car, not the database row.
//  - an active walk-in pay-out booking. These have no endTime (open-ended —
//    the buyer pays on exit), so they can never be matched by a time-window
//    overlap and must be counted unconditionally like 'overdue'.
//  - a scheduled (accepted/active) booking whose window overlaps the
//    requested window (defaults to "right now" when no window is given).
export function occupiedMatch({ vehicleType, start, end, excludeBookingId }) {
  return {
    ...(excludeBookingId ? { _id: { $ne: excludeBookingId } } : {}),
    ...(vehicleType ? { vehicleType } : {}),
    $or: [
      { status: 'overdue' },
      { bookingType: 'walkin', paymentMode: 'pay_out', status: 'active' },
      {
        status: { $in: ['accepted', 'active'] },
        paymentStatus: { $in: ['paid', 'pending'] },
        startTime: { $lt: end },
        endTime: { $gt: start },
      },
    ],
  };
}

/**
 * Is this vehicle already occupying/holding a slot ANYWHERE (any parking space) for a window
 * overlapping [start, end)? Mirrors getAvailability()'s definition of "occupied" but scoped
 * by vehicleNumber instead of parkingSpace.
 *
 * Used by booking.service.js and partner.service.js to enforce the rule: one vehicle can only
 * have one active/overlapping booking at any point in time, across all parking spaces.
 *
 * @param {string} vehicleNumber - the plate/vehicle identifier (should be normalized before calling)
 * @param {object} [opts]
 * @param {Date|string} [opts.start] - window start. Omitted = "right now"
 * @param {Date|string} [opts.end] - window end. Omitted = "right now"
 * @param {string} [opts.excludeBookingId] - exclude this booking from the check (e.g. when
 *   re-validating an existing booking)
 * @returns {Promise<{_id, parkingSpace, startTime, endTime, status}|null>} the conflicting
 *   booking document (lean), or null if no conflict.
 */
export async function findVehicleOverlap(vehicleNumber, { start, end, excludeBookingId } = {}) {
  if (!vehicleNumber) return null;
  const now = new Date();
  return Booking.findOne({
    vehicleNumber,
    ...occupiedMatch({ start: start || now, end: end || now, excludeBookingId }),
  }).select('_id parkingSpace startTime endTime status').lean();
}

/**
 * Availability for ONE parking space (optionally scoped to one vehicle type).
 *
 * @param {object|string} parkingOrId - a ParkingSpace document/lean object (preferred — avoids
 *   a refetch), or its _id.
 * @param {object} [opts]
 * @param {string|null} [opts.vehicleType] - 'twoWheeler'|'fourWheeler'|'heavyWheeler', or
 *   null/omitted for total capacity.
 * @param {Date|string} [opts.start] - window start. Omitted = "right now" (a zero-width
 *   window at the current instant), which is what a browse/listing card wants.
 * @param {Date|string} [opts.end] - window end. Pass both start+end for a future-dated
 *   pre-booking search.
 * @param {object} [opts.config] - a pre-fetched SystemConfig, to avoid re-querying it once
 *   per space when checking many spaces (see getAvailabilityForSpaces for the batch path).
 * @param {string} [opts.excludeBookingId] - exclude this booking from the occupied count
 *   (e.g. when re-validating capacity for a booking that already holds a spot, such as
 *   extendBooking).
 * @returns {Promise<{parking, capacity:number, occupied:number, reserved:number,
 *   available:number, availableForWalkIn:number}|null>} null if the parking space doesn't exist.
 *   `available` already has the walk-in reserve subtracted (use this for pre-booking).
 *   `availableForWalkIn` has NOT (use this when checking whether a walk-in can be created —
 *   walk-ins are meant to be able to consume the reserve).
 */
export async function getAvailability(parkingOrId, opts = {}) {
  const parking = parkingOrId && parkingOrId._id
    ? parkingOrId
    : await ParkingSpace.findById(parkingOrId);
  if (!parking) return null;

  const vehicleType = normalizeVehicleType(opts.vehicleType);
  const capacity = getCapacity(parking, vehicleType);

  const now = new Date();
  const start = opts.start ? new Date(opts.start) : now;
  const end = opts.end ? new Date(opts.end) : now;

  // Slots blocked by the seller (maintenance/VIP) are unusable for the window.
  const slotsEnabled = parking.slotMode && parking.slotMode !== 'none';
  const [bookedRows, heldCount, blockedCount] = await Promise.all([
    Booking.find({
      parkingSpace: parking._id,
      ...occupiedMatch({ vehicleType, start, end, excludeBookingId: opts.excludeBookingId }),
    }).select('bookingType').lean(),
    Reservation.countDocuments({
      parkingSpace: parking._id,
      ...(vehicleType ? { vehicleType } : {}),
      status: { $in: ['held_soft', 'held_hard'] },
      expiresAt: { $gt: now },
      startTime: { $lt: end },
      endTime: { $gt: start },
    }),
    slotsEnabled
      ? SlotBlock.countDocuments({
          parkingSpace: parking._id,
          ...(vehicleType ? { vehicleType } : {}),
          start: { $lt: end },
          end: { $gt: start },
        })
      : 0,
  ]);

  let occupiedWalkIn = 0;
  let occupiedOnline = heldCount + blockedCount;
  for (const b of bookedRows) {
    if (b.bookingType === 'walkin') {
      occupiedWalkIn++;
    } else {
      occupiedOnline++;
    }
  }

  const occupied = occupiedWalkIn + occupiedOnline;
  const reserved = await resolveReserve(parking, capacity, opts.config);
  const physicalAvailable = Math.max(0, capacity - occupied);
  const onlineAvailable = physicalAvailable;
  const walkInQuotaAvailable = Math.max(0, reserved - occupiedWalkIn);

  return {
    parking,
    capacity,
    occupied,
    occupiedOnline,
    occupiedWalkIn,
    reserved,
    available: onlineAvailable,
    availableForWalkIn: physicalAvailable,
    walkInQuotaAvailable,
    reservedWalkInQuota: reserved,
    reservedWalkInAvailable: walkInQuotaAvailable,
  };
}

/**
 * Batch version of getAvailability for a listing page — one aggregation for
 * occupied bookings and one for held reservations across ALL given spaces,
 * instead of the ~3 queries-per-space-per-vehicle-type the old per-space
 * functions ran. Returns a Map keyed by parkingSpace._id.toString() with:
 *   { capacity, occupied, reserved, available, availableForWalkIn,
 *     vehicleAvailability: { twoWheeler, fourWheeler, heavyWheeler } }
 *
 * @param {Array<object>} spaces - ParkingSpace documents/lean objects.
 * @param {object} [opts] - same start/end/config as getAvailability.
 */
export async function getAvailabilityForSpaces(spaces, opts = {}) {
  const result = new Map();
  if (!spaces?.length) return result;

  const now = new Date();
  const start = opts.start ? new Date(opts.start) : now;
  const end = opts.end ? new Date(opts.end) : now;
  const ids = spaces.map((s) => s._id);

  const groupStage = {
    _id: {
      space: '$parkingSpace',
      vehicleType: '$vehicleType',
      isWalkIn: { $eq: ['$bookingType', 'walkin'] }
    },
    count: { $sum: 1 }
  };

  const [bookedRows, heldRows] = await Promise.all([
    Booking.aggregate([
      { $match: { parkingSpace: { $in: ids }, ...occupiedMatch({ start, end }) } },
      { $group: groupStage },
    ]),
    Reservation.aggregate([
      {
        $match: {
          parkingSpace: { $in: ids },
          status: { $in: ['held_soft', 'held_hard'] },
          expiresAt: { $gt: now },
          startTime: { $lt: end },
          endTime: { $gt: start },
        },
      },
      {
        $group: {
          _id: { space: '$parkingSpace', vehicleType: '$vehicleType', isWalkIn: { $literal: false } },
          count: { $sum: 1 }
        }
      },
    ]),
  ]);

  // spaceId -> { total, walkIn, online, byType: { twoWheeler, ... } }
  const occupiedByspace = new Map();
  for (const row of [...bookedRows, ...heldRows]) {
    const spaceId = row._id?.space?.toString();
    if (!spaceId) continue;
    const vt = row._id.vehicleType;
    const isWalkIn = Boolean(row._id.isWalkIn);
    const count = row.count;

    const entry = occupiedByspace.get(spaceId) || {
      total: 0,
      walkIn: 0,
      online: 0,
      byType: {
        twoWheeler: { total: 0, walkIn: 0, online: 0 },
        fourWheeler: { total: 0, walkIn: 0, online: 0 },
        heavyWheeler: { total: 0, walkIn: 0, online: 0 },
      }
    };

    entry.total += count;
    if (isWalkIn) {
      entry.walkIn += count;
    } else {
      entry.online += count;
    }

    if (VEHICLE_TYPES.includes(vt)) {
      if (!entry.byType[vt]) {
        entry.byType[vt] = { total: 0, walkIn: 0, online: 0 };
      }
      entry.byType[vt].total += count;
      if (isWalkIn) {
        entry.byType[vt].walkIn += count;
      } else {
        entry.byType[vt].online += count;
      }
    }
    occupiedByspace.set(spaceId, entry);
  }

  const config = opts.config !== undefined ? opts.config : await SystemConfig.findOne();

  for (const parking of spaces) {
    const spaceId = parking._id.toString();
    const occ = occupiedByspace.get(spaceId) || {
      total: 0,
      walkIn: 0,
      online: 0,
      byType: {
        twoWheeler: { total: 0, walkIn: 0, online: 0 },
        fourWheeler: { total: 0, walkIn: 0, online: 0 },
        heavyWheeler: { total: 0, walkIn: 0, online: 0 },
      }
    };

    const capacity = getCapacity(parking, null);

    const vehicleAvailability = {};
    const vehicleReserved = {};
    const vehicleOccupied = {};
    const vehicleAvailableForWalkIn = {};

    let sumVehicleReserved = 0;
    let hasVehicleSpots = false;

    for (const vt of VEHICLE_TYPES) {
      const vtCapacity = getCapacity(parking, vt);
      if (!vtCapacity) {
        vehicleAvailability[vt] = 0;
        vehicleReserved[vt] = 0;
        vehicleOccupied[vt] = 0;
        vehicleAvailableForWalkIn[vt] = 0;
        continue;
      }
      hasVehicleSpots = true;
      const vtOccupiedWalkIn = occ.byType[vt]?.walkIn || 0;
      const vtOccupiedOnline = occ.byType[vt]?.online || 0;
      const vtOccupiedTotal = vtOccupiedWalkIn + vtOccupiedOnline;

      const vtReserved = await resolveReserve(parking, vtCapacity, config);
      sumVehicleReserved += vtReserved;

      const vtAvailable = Math.max(0, vtCapacity - vtOccupiedTotal);

      vehicleReserved[vt] = vtReserved;
      vehicleOccupied[vt] = vtOccupiedTotal;
      // Both online and walk-in share the same available slots
      vehicleAvailability[vt] = vtAvailable;
      vehicleAvailableForWalkIn[vt] = vtAvailable;
    }

    const reserved = hasVehicleSpots ? sumVehicleReserved : await resolveReserve(parking, capacity, config);
    const availableTotal = Math.max(0, capacity - occ.total);

    result.set(spaceId, {
      capacity,
      occupied: occ.total,
      occupiedOnline: occ.online,
      occupiedWalkIn: occ.walkIn,
      reserved,
      available: availableTotal,
      availableForWalkIn: availableTotal,
      walkInQuotaAvailable: availableTotal,
      reservedWalkInQuota: reserved,
      reservedWalkInAvailable: reserved,
      vehicleAvailability,
      vehicleReserved,
      vehicleOccupied,
      vehicleAvailableForWalkIn,
    });
  }

  return result;
}
