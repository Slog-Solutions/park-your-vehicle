// backend/services/vehicleTracker.service.js
// Admin tooling: find a vehicle by its number plate, and see which vehicles are
// parked / booked at each parking space right now.
import mongoose from "mongoose";
import Booking from "../models/Booking.js";
import ParkingSpace from "../models/ParkingSpace.js";

// A vehicle is physically in the space once it has checked in ("active") or overstayed
// ("overdue"). Passes don't change status per visit — they flip isCurrentlyParked instead.
const PARKED_STATUSES = ["active", "overdue"];
// Reserved but not checked in yet.
const UPCOMING_STATUSES = ["pending", "accepted", "confirmed"];

const MIN_QUERY_LENGTH = 3;
const MAX_QUERY_LENGTH = 15;
const MAX_BOOKINGS_PER_SEARCH = 300;
const MAX_VEHICLES_PER_SEARCH = 25;
const MAX_BOOKINGS_PER_SPACE = 500;

// Explicit allow-list: OTPs, payment/gateway ids and the driving-licence URL never leave the server.
const BOOKING_FIELDS = [
  "user", "parkingSpace",
  "vehicleNumber", "vehicleType", "vehicleModel", "chassisNumber", "customerName", "contactNumber",
  "status", "paymentStatus", "paymentMode", "paymentMethod", "bookingType", "durationType",
  "isPass", "passType", "passStart", "passEnd", "passUsage", "isCurrentlyParked",
  "startTime", "endTime", "startedAt", "sessionEndAt", "completedAt", "cancelledAt",
  "cancelReason", "completionReason", "totalPrice", "lateFee", "overdueFinePaid",
  "invoiceNumber", "createdAt",
].join(" ");

const SPACE_FIELDS =
  "parkingId title address location status isOnline isDeleted parkingType region totalSpots availableSpots vehicleSpots owner";

const PARKING_ID_PREFIX = "PYV-";

// ── Mongo filters (classify() below mirrors these — keep them in sync) ──────────

const parkedFilter = () => ({
  $or: [
    { status: { $in: PARKED_STATUSES } },
    { isPass: true, isCurrentlyParked: true },
  ],
});

const upcomingFilter = (now) => ({
  status: { $in: UPCOMING_STATUSES },
  isCurrentlyParked: { $ne: true },
  // Not expired: open-ended, still in its booked window, or a pass that is still valid
  $or: [{ endTime: null }, { endTime: { $gt: now } }, { passEnd: { $gt: now } }],
});

function classify(b, now) {
  if (PARKED_STATUSES.includes(b.status) || (b.isPass && b.isCurrentlyParked)) return "parked";
  if (UPCOMING_STATUSES.includes(b.status)) {
    const stillValid = !b.endTime || new Date(b.endTime) > now || (b.passEnd && new Date(b.passEnd) > now);
    if (stillValid) return "upcoming";
  }
  return "past";
}

// ── Helpers ──────────────────────────────────────────────────────────────────

const badRequest = (message) => {
  const err = new Error(message);
  err.status = 400;
  return err;
};

const normalizePlate = (v) => String(v ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
const escapeRegex = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function toBookingView(b, now) {
  const { passUsage, ...rest } = b;
  const phase = classify(b, now);

  let parkedSince = null;
  if (phase === "parked") {
    const lastEntry = b.isPass ? passUsage?.[passUsage.length - 1] : null;
    parkedSince = lastEntry?.checkInTime || b.startedAt || null;
  }

  const overstayMinutes =
    phase === "parked" && !b.isPass && b.sessionEndAt && new Date(b.sessionEndAt) < now
      ? Math.floor((now - new Date(b.sessionEndAt)) / 60000)
      : 0;

  return { ...rest, phase, parkedSince, overstayMinutes, passEntries: passUsage?.length || 0 };
}

const withOccupancy = (space, counts) => {
  const currentlyParked = counts?.parked || 0;
  return {
    ...space,
    currentlyParked,
    upcomingBookings: counts?.upcoming || 0,
    occupancyPercent: space.totalSpots ? Math.min(100, Math.round((currentlyParked / space.totalSpots) * 100)) : 0,
  };
};

// ── Vehicle search ───────────────────────────────────────────────────────────

/**
 * Search bookings by (part of) a vehicle number and group them per vehicle:
 * where it is parked right now, its upcoming bookings, and its past history.
 */
export const searchVehiclesByNumber = async ({ q }) => {
  const normalized = normalizePlate(q);
  if (normalized.length < MIN_QUERY_LENGTH) {
    throw badRequest(`Enter at least ${MIN_QUERY_LENGTH} letters/digits of the vehicle number`);
  }
  if (normalized.length > MAX_QUERY_LENGTH) {
    throw badRequest("Vehicle number is too long");
  }

  // Older bookings may hold plates typed with spaces/hyphens, so allow those between characters.
  // `normalized` is A-Z0-9 only, so nothing user-supplied is a regex operator.
  const pattern = normalized.split("").join("[\\s-]*");
  const now = new Date();

  const rows = await Booking.find({ vehicleNumber: new RegExp(pattern, "i") })
    .select(BOOKING_FIELDS)
    .populate("user", "name email phone")
    .populate({
      path: "parkingSpace",
      select: "parkingId title address location owner",
      populate: { path: "owner", select: "name phone" },
    })
    .sort({ createdAt: -1 })
    .limit(MAX_BOOKINGS_PER_SEARCH + 1)
    .maxTimeMS(15000)
    .lean();

  let truncated = rows.length > MAX_BOOKINGS_PER_SEARCH;
  if (truncated) rows.length = MAX_BOOKINGS_PER_SEARCH;

  // Rows are newest-first, so the first booking seen for a plate carries its latest details.
  const groups = new Map();
  for (const row of rows) {
    const plate = normalizePlate(row.vehicleNumber);
    let g = groups.get(plate);
    if (!g) {
      g = {
        vehicleNumber: row.vehicleNumber,
        exactMatch: plate === normalized,
        vehicleType: row.vehicleType || null,
        vehicleModel: row.vehicleModel || null,
        chassisNumber: row.chassisNumber || null,
        parked: [],
        upcoming: [],
        past: [],
        spaces: new Set(),
        completedBookings: 0,
        cancelledBookings: 0,
        lastSeen: row.createdAt,
      };
      groups.set(plate, g);
    }

    const view = toBookingView(row, now);
    g[view.phase].push(view);
    if (row.parkingSpace?._id) g.spaces.add(String(row.parkingSpace._id));
    if (row.status === "completed") g.completedBookings++;
    if (row.status === "cancelled") g.cancelledBookings++;
  }

  const rank = (v) => (v.parked.length ? 0 : v.upcoming.length ? 1 : 2);
  let vehicles = [...groups.values()]
    .map(({ spaces, ...g }) => ({
      ...g,
      currentStatus: g.parked.length ? "parked" : g.upcoming.length ? "booked" : "idle",
      totalBookings: g.parked.length + g.upcoming.length + g.past.length,
      uniqueLocations: spaces.size,
    }))
    .sort((a, b) => Number(b.exactMatch) - Number(a.exactMatch) || rank(a) - rank(b) || new Date(b.lastSeen) - new Date(a.lastSeen));

  if (vehicles.length > MAX_VEHICLES_PER_SEARCH) {
    vehicles = vehicles.slice(0, MAX_VEHICLES_PER_SEARCH);
    truncated = true;
  }

  return { query: String(q), normalizedQuery: normalized, total: vehicles.length, truncated, vehicles };
};

// ── Parking occupancy ────────────────────────────────────────────────────────

/**
 * Every parking space with how many vehicles are parked / booked there right now.
 * Sorted busiest first. Paginated in memory (counts are computed, so can't be sorted by Mongo).
 */
export const getParkingOccupancy = async ({ q, occupied, page, limit }) => {
  const now = new Date();
  const pageNum = Math.max(1, parseInt(page) || 1);
  const pageSize = Math.min(100, Math.max(1, parseInt(limit) || 24));

  const [parkedAgg, upcomingAgg] = await Promise.all([
    Booking.aggregate([{ $match: parkedFilter() }, { $group: { _id: "$parkingSpace", count: { $sum: 1 } } }]),
    Booking.aggregate([{ $match: upcomingFilter(now) }, { $group: { _id: "$parkingSpace", count: { $sum: 1 } } }]),
  ]);

  const counts = new Map();
  const bump = (id, key, n) => {
    const c = counts.get(String(id)) || { parked: 0, upcoming: 0 };
    c[key] += n;
    counts.set(String(id), c);
  };
  parkedAgg.forEach((r) => bump(r._id, "parked", r.count));
  upcomingAgg.forEach((r) => bump(r._id, "upcoming", r.count));

  const busyIds = [...parkedAgg, ...upcomingAgg].map((r) => r._id);

  // Soft-deleted spaces are hidden — unless a vehicle is still recorded there, so none goes missing.
  const and = [{ $or: [{ isDeleted: { $ne: true } }, { _id: { $in: busyIds } }] }];
  if (occupied === true || occupied === "true") and.push({ _id: { $in: busyIds } });
  const text = String(q ?? "").trim();
  if (text) {
    const rx = new RegExp(escapeRegex(text), "i");
    and.push({
      $or: [
        { title: rx }, { "address.street": rx }, { "address.city": rx }, { "address.state": rx }, { "address.zipCode": rx },
        { parkingId: rx }, // matches "PYV-7F3K9A" whole or a partial tail like "7F3K9A"
      ],
    });
  }

  const spaces = await ParkingSpace.find({ $and: and })
    .select(SPACE_FIELDS)
    .populate("owner", "name phone")
    .lean();

  const rows = spaces
    .map((s) => withOccupancy(s, counts.get(String(s._id))))
    .sort((a, b) =>
      b.currentlyParked - a.currentlyParked ||
      b.upcomingBookings - a.upcomingBookings ||
      String(a.title).localeCompare(String(b.title))
    );

  let totalParked = 0;
  let totalUpcoming = 0;
  counts.forEach((c) => { totalParked += c.parked; totalUpcoming += c.upcoming; });

  return {
    summary: { spacesWithVehicles: counts.size, currentlyParked: totalParked, upcomingBookings: totalUpcoming },
    total: rows.length,
    page: pageNum,
    pages: Math.max(1, Math.ceil(rows.length / pageSize)),
    spaces: rows.slice((pageNum - 1) * pageSize, pageNum * pageSize),
  };
};

/**
 * One parking space: every vehicle parked there now and every open booking.
 */
export const getParkingSpaceOccupancy = async (id) => {
  // Accept either a Mongo _id or a parkingId code ("PYV-7F3K9A", or just "7F3K9A" —
  // the prefix is filled in if missing) so a search result or a typed-in code both work.
  let space;
  if (mongoose.isValidObjectId(id)) {
    space = await ParkingSpace.findById(id).select(SPACE_FIELDS).populate("owner", "name email phone").lean();
  } else {
    const raw = String(id ?? "").trim().toUpperCase();
    if (!raw) throw badRequest("Invalid parking space id");
    const normalized = raw.startsWith(PARKING_ID_PREFIX) ? raw : `${PARKING_ID_PREFIX}${raw}`;
    space = await ParkingSpace.findOne({ parkingId: normalized }).select(SPACE_FIELDS).populate("owner", "name email phone").lean();
  }

  if (!space) {
    const err = new Error("Parking space not found");
    err.status = 404;
    throw err;
  }

  const now = new Date();
  const find = (filter, sort) =>
    Booking.find({ parkingSpace: space._id, ...filter })
      .select(BOOKING_FIELDS)
      .populate("user", "name email phone")
      .sort(sort)
      .limit(MAX_BOOKINGS_PER_SPACE)
      .lean();

  const [parked, upcoming] = await Promise.all([
    find(parkedFilter(), { startedAt: -1 }),
    find(upcomingFilter(now), { startTime: 1 }),
  ]);

  return {
    space: withOccupancy(space, { parked: parked.length, upcoming: upcoming.length }),
    parked: parked.map((b) => toBookingView(b, now)),
    upcoming: upcoming.map((b) => toBookingView(b, now)),
  };
};
