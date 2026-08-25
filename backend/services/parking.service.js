// backend/services/parking.service.js
// -----------------------------------------------------------------------------
// Authoritative Service Layer for Parking Domain (Sessions 1 & 2: Inventory, Capacity, Availability, Parking CRUD)
// Restructuring Plan: Phase 3B – Parking Domain
// Governed by: Gate 3B Execution Rules (100% API & Behavior Compatibility)
// -----------------------------------------------------------------------------

import mongoose from 'mongoose';
import ParkingSpace from '../models/ParkingSpace.js';
import BookedSlot from '../models/BookedSlot.js';
import SystemConfig from '../models/SystemConfig.js';
import { getAvailability, getAvailabilityForSpaces, VEHICLE_TYPES } from './availabilityService.js';
import * as parkingMediaService from './parkingMedia.service.js';

/**
 * Calculates applicable total spots based on date range or day of week overrides.
 * @param {Object} parking - Parking space object or document
 * @param {Date|string} date - Date to evaluate capacity overrides for
 * @returns {number} Applicable total spots
 */
export function getApplicableSpots(parking, date) {
  const d = new Date(date);
  const day = d.getDay();

  // 1. Date range
  const dateOverride = parking.slotOverrides?.find(o =>
    o.type === "date_range" &&
    new Date(o.startDateTime) <= d &&
    new Date(o.endDateTime) >= d
  );

  if (dateOverride?.totalSpots) return dateOverride.totalSpots;

  // 2. Day of week
  const dayOverride = parking.slotOverrides?.find(o =>
    o.type === "day_of_week" &&
    o.daysOfWeek?.includes(day)
  );

  if (dayOverride?.totalSpots) return dayOverride.totalSpots;

  // 3. Default
  return parking.totalSpots;
}

/**
 * Fetches availability slots array for a parking space.
 * @param {string} spaceId - ParkingSpace MongoDB ID
 * @returns {Promise<{availability: Array}>}
 */
export async function getParkingSpaceAvailability(spaceId) {
  const parkingSpace = await ParkingSpace.findById(spaceId);
  if (!parkingSpace || parkingSpace.isDeleted) {
    const err = new Error('Parking space not found');
    err.status = 404;
    throw err;
  }

  const availability = (parkingSpace.availability || [])
    .flatMap(avail => (avail.slots || []).map(slot => ({
      startTime: slot.startTime?.toISOString() || null,
      endTime: slot.endTime?.toISOString() || null,
      isBooked: !!slot.isBooked,
    })));

  return { availability };
}

/**
 * Toggles online status of a parking space by its owner.
 * @param {Object} params
 * @param {string} params.id - ParkingSpace ID
 * @param {Object} params.user - Authenticated user object
 * @param {boolean} params.isOnline - Desired boolean online state
 * @param {string} params.protocol - HTTP protocol for photo URL formatting
 * @param {string} params.host - Host header for photo URL formatting
 * @returns {Promise<{message: string, parkingSpace: Object}>}
 */
export async function setOnlineStatus({ id, user, isOnline, protocol, host }) {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    const err = new Error('Invalid parking space id');
    err.status = 400;
    throw err;
  }

  const parkingSpace = await ParkingSpace.findById(id);
  if (!parkingSpace || parkingSpace.isDeleted) {
    const err = new Error('Parking space not found');
    err.status = 404;
    throw err;
  }

  if (parkingSpace.owner.toString() !== user._id.toString()) {
    const err = new Error('Not authorized');
    err.status = 403;
    throw err;
  }

  parkingSpace.isOnline = isOnline;
  await parkingSpace.save();

  const psObj = parkingSpace.toObject();
  psObj.photos = parkingMediaService.normalizePhotoUrls(psObj.photos, protocol, host);

  return { message: 'Status updated', parkingSpace: psObj };
}

/**
 * Updates total parking spot inventory while verifying against future bookings.
 * @param {Object} params
 * @param {string} params.id - ParkingSpace ID
 * @param {Object} params.user - Authenticated user object
 * @param {number} params.totalSpots - Desired total spots
 * @param {string} params.protocol - HTTP protocol for photo URL formatting
 * @param {string} params.host - Host header for photo URL formatting
 * @returns {Promise<{message: string, parkingSpace: Object}>}
 */
export async function updateParkingSlots({ id, user, totalSpots, protocol, host }) {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    const err = new Error('Invalid parking space id');
    err.status = 400;
    throw err;
  }

  const parkingSpace = await ParkingSpace.findById(id);
  if (!parkingSpace || parkingSpace.isDeleted) {
    const err = new Error('Parking space not found');
    err.status = 404;
    throw err;
  }

  if (parkingSpace.owner.toString() !== user._id.toString()) {
    const err = new Error('Not authorized');
    err.status = 403;
    throw err;
  }

  // Check if the new totalSpots is less than the number of currently booked slots
  const bookedCount = await BookedSlot.countDocuments({
    parkingSpace: id,
    isCancelled: { $ne: true },
    endTime: { $gt: new Date() } // Only consider future bookings
  });

  if (totalSpots < bookedCount) {
    const err = new Error(`Cannot reduce total slots to ${totalSpots}. There are currently ${bookedCount} future bookings.`);
    err.status = 400;
    throw err;
  }

  // Update totalSpots. availableSpots is no longer stored/recalculated here —
  // availability is always derived live (services/availabilityService.js).
  parkingSpace.totalSpots = totalSpots;

  await parkingSpace.save();

  const psObj = parkingSpace.toObject();
  // Re-apply photo URL normalization for response consistency
  psObj.photos = parkingMediaService.normalizePhotoUrls(psObj.photos, protocol, host);

  return { message: 'Parking slots updated successfully', parkingSpace: psObj };
}

// =============================================================================
// SESSION 2: PARKING CRUD SERVICE METHODS
// =============================================================================

function parseJSONField(field) {
  if (!field) return [];
  if (typeof field === "string") {
    try {
      return JSON.parse(field);
    } catch {
      return [];
    }
  }
  if (Array.isArray(field)) return field;
  return [];
}

function validateOverrides(pricingOverrides, slotOverrides) {
  for (const p of pricingOverrides) {
    if (!p.type) throw new Error("pricingOverride type required");
    if (p.type === "day_of_week" && !Array.isArray(p.daysOfWeek)) {
      throw new Error("daysOfWeek must be array");
    }
    if (p.type === "date_range" && (!p.startDateTime || !p.endDateTime)) {
      throw new Error("date range requires start & end");
    }
  }

  for (const s of slotOverrides) {
    if (!s.totalSpots) throw new Error("slotOverride totalSpots required");
    if (s.type === "day_of_week" && !Array.isArray(s.daysOfWeek)) {
      throw new Error("slotOverride daysOfWeek must be array");
    }
  }
}

/**
 * Register a new Parking Space.
 */
export async function registerParkingSpace({ userId, body, photos, protocol, host }) {
  const {
    title,
    description,
    location,
    address,
    pricePerHour,
    priceParking,
    availability,
    totalSpots,
    amenities,
    pinkParking,
    parkingType,
    discount,
    registrationType,
    startDateTime,
    endDateTime,
    pricing,
    lateFeePerHour
  } = body;

  let pricingParsed = pricing;
  let vehicleSpots = body.vehicleSpots;

  if (typeof vehicleSpots === "string") {
    try {
      vehicleSpots = JSON.parse(vehicleSpots);
    } catch (err) {
      const e = new Error("Invalid vehicleSpots format");
      e.status = 400;
      throw e;
    }
  }

  if (typeof pricing === "string") {
    try {
      pricingParsed = JSON.parse(pricing);
    } catch (err) {
      const e = new Error('"pricing" is not valid JSON');
      e.status = 400;
      throw e;
    }
  }

  if (pricingParsed?.hourly) {
    const vehicles = ["twoWheeler", "fourWheeler", "heavyWheeler"];
    for (const v of vehicles) {
      const slabs = pricingParsed?.hourly?.[v]?.slabs;
      if (slabs && slabs.length > 0) {
        slabs.sort((a, b) => a.fromHour - b.fromHour);
        if (slabs[0].type !== "fixed" || slabs[0].fromHour !== 0) {
          const e = new Error(`${v} first slab must start from 0 and be fixed`);
          e.status = 400;
          throw e;
        }
      }
    }
  }

  let addressParsed = address;
  if (typeof address === 'string') {
    try {
      addressParsed = JSON.parse(address);
    } catch (err) {
      const e = new Error('"address" is not valid JSON');
      e.status = 400;
      throw e;
    }
  }

  let availabilityParsed = availability;
  if (typeof availability === 'string') {
    try {
      availabilityParsed = JSON.parse(availability);
    } catch (err) {
      const e = new Error('"availability" is not valid JSON');
      e.status = 400;
      throw e;
    }
  }

  let locationParsed = location;
  if (typeof location === 'string') {
    try {
      locationParsed = JSON.parse(location);
    } catch { }
  }

  let coords;
  if (locationParsed) {
    if (locationParsed.type === 'Point' && Array.isArray(locationParsed.coordinates)) {
      coords = locationParsed.coordinates.map(Number);
    } else if (Array.isArray(locationParsed) && locationParsed.length === 2) {
      coords = locationParsed.map(Number);
    } else if (locationParsed.lng !== undefined && locationParsed.lat !== undefined) {
      coords = [Number(locationParsed.lng), Number(locationParsed.lat)];
    } else if (locationParsed.longitude !== undefined && locationParsed.latitude !== undefined) {
      coords = [Number(locationParsed.longitude), Number(locationParsed.latitude)];
    }
  }

  if ((!coords || coords.some(Number.isNaN)) && body.lat !== undefined && body.lng !== undefined) {
    coords = [Number(body.lng), Number(body.lat)];
  }

  if (!coords || coords.length !== 2) {
    const e = new Error('Invalid location coordinates');
    e.status = 400;
    throw e;
  }

  const [lonNum, latNum] = coords.map(v => Number(v));
  const valid =
    Number.isFinite(lonNum) && Number.isFinite(latNum) &&
    lonNum >= -180 && lonNum <= 180 &&
    latNum >= -90 && latNum <= 90;
  if (!valid) {
    const e = new Error('Invalid location coordinates');
    e.status = 400;
    throw e;
  }

  let amenitiesParsed = amenities;
  if (typeof amenities === 'string') {
    if (amenities.trim().startsWith('[')) {
      try { amenitiesParsed = JSON.parse(amenities); } catch { amenitiesParsed = []; }
    } else {
      amenitiesParsed = amenities.split(',').map(s => s.trim()).filter(Boolean);
    }
  }
  if (!Array.isArray(amenitiesParsed)) amenitiesParsed = [];

  let discountNum = 0;
  if (discount !== undefined && discount !== null) {
    discountNum = Number(discount);
    if (Number.isNaN(discountNum)) discountNum = 0;
    discountNum = Math.max(0, Math.min(100, discountNum));
  }

  if (registrationType === "duration") {
    if (!startDateTime || !endDateTime) {
      const e = new Error("Start DateTime and End DateTime are required");
      e.status = 400;
      throw e;
    }
    if (new Date(endDateTime) <= new Date(startDateTime)) {
      const e = new Error("End DateTime must be greater than Start DateTime");
      e.status = 400;
      throw e;
    }
  }

  const pricingOverridesParsed = parseJSONField(body.pricingOverrides);
  const slotOverridesParsed = parseJSONField(body.slotOverrides);

  try {
    validateOverrides(pricingOverridesParsed, slotOverridesParsed);
  } catch (err) {
    const e = new Error(err.message);
    e.status = 400;
    throw e;
  }

  const normalizedPricingOverrides = pricingOverridesParsed.map(p => ({
    ...p,
    startDateTime: p.startDateTime ? new Date(p.startDateTime) : undefined,
    endDateTime: p.endDateTime ? new Date(p.endDateTime) : undefined,
    daysOfWeek: p.daysOfWeek || []
  }));

  const normalizedSlotOverrides = slotOverridesParsed.map(s => ({
    ...s,
    startDateTime: s.startDateTime ? new Date(s.startDateTime) : undefined,
    endDateTime: s.endDateTime ? new Date(s.endDateTime) : undefined,
    daysOfWeek: s.daysOfWeek || [],
    totalSpots: Number(s.totalSpots)
  }));

  const parkingSpace = new ParkingSpace({
    owner: userId,
    title,
    description,
    location: { type: 'Point', coordinates: [lonNum, latNum] },
    address: addressParsed,
    pricePerHour,
    priceParking,
    totalSpots,
    availableSpots: totalSpots,
    vehicleSpots: vehicleSpots || undefined,
    availableVehicleSpots: vehicleSpots || undefined,
    availability: availabilityParsed,
    amenities: amenitiesParsed,
    photos: photos || [],
    discount: discountNum,
    pricing: pricingParsed || {},
    pricingOverrides: normalizedPricingOverrides,
    slotOverrides: normalizedSlotOverrides,
    registrationType: registrationType,
    startDateTime: registrationType === "duration" ? startDateTime : null,
    endDateTime: registrationType === "duration" ? endDateTime : null,
    lateFeePerHour: Number(lateFeePerHour) || 0,
    pinkParking: pinkParking === true || pinkParking === 'true' || pinkParking === 1,
    parkingType: ['government', 'private', 'home'].includes(parkingType) ? parkingType : 'private'
  });

  await parkingSpace.save();

  const parkingObj = parkingSpace.toObject();
  parkingObj.photos = parkingMediaService.normalizePhotoUrls(parkingObj.photos, protocol, host);

  return { message: 'Parking space registered successfully!', data: parkingObj };
}

/**
 * Update an existing Parking Space.
 */
export async function updateParkingSpace({ id, user, body, newPhotos, protocol, host }) {
  const parkingSpace = await ParkingSpace.findById(id);
  if (!parkingSpace) {
    const e = new Error('Parking space not found');
    e.status = 404;
    throw e;
  }

  if (parkingSpace.owner.toString() !== user._id.toString()) {
    const e = new Error('Not authorized');
    e.status = 403;
    throw e;
  }

  const newRegistrationType = body.registrationType || parkingSpace.registrationType;

  if (body.pricing) {
    if (typeof body.pricing === "string") {
      try {
        body.pricing = JSON.parse(body.pricing);
      } catch {
        const e = new Error("Invalid pricing JSON");
        e.status = 400;
        throw e;
      }
    }
  }

  if (newRegistrationType === "duration") {
    const start = body.startDateTime || parkingSpace.startDateTime;
    const end = body.endDateTime || parkingSpace.endDateTime;

    if (!start || !end) {
      const e = new Error("Start DateTime and End DateTime are required for duration parking");
      e.status = 400;
      throw e;
    }

    if (new Date(end) <= new Date(start)) {
      const e = new Error("End DateTime must be greater than Start DateTime");
      e.status = 400;
      throw e;
    }

    if (new Date(end) > new Date()) {
      body.isExpired = false;
      body.isOnline = true;
    }
  }

  if (body.registrationType === "permanent") {
    body.startDateTime = null;
    body.endDateTime = null;
    body.isExpired = false;
  }

  if (newPhotos && newPhotos.length > 0) {
    const existing = Array.isArray(parkingSpace.photos) ? parkingSpace.photos : [];
    body.photos = [...existing, ...newPhotos];
  }

  if (body.slotOverrides) {
    if (!Array.isArray(body.slotOverrides)) {
      const e = new Error("slotOverrides must be an array");
      e.status = 400;
      throw e;
    }

    body.slotOverrides = body.slotOverrides.map((s) => {
      const start = new Date(s.startDateTime);
      const end = new Date(s.endDateTime);

      if (!start || !end || isNaN(start) || isNaN(end)) {
        const e = new Error("Invalid slotOverrides date format");
        e.status = 400;
        throw e;
      }

      if (end <= start) {
        const e = new Error("slotOverrides endDateTime must be greater than startDateTime");
        e.status = 400;
        throw e;
      }

      return {
        startDateTime: start,
        endDateTime: end,
        totalSpots: Number(s.totalSpots)
      };
    });
  }

  const updatedSpace = await ParkingSpace.findByIdAndUpdate(
    id,
    { $set: body },
    { new: true }
  );

  const updatedObj = updatedSpace.toObject();
  updatedObj.photos = parkingMediaService.normalizePhotoUrls(updatedObj.photos, protocol, host);

  return updatedObj;
}

/**
 * Delete a Parking Space (Soft Delete).
 */
export async function deleteParkingSpace({ id, user }) {
  const parkingSpace = await ParkingSpace.findById(id);
  if (!parkingSpace) {
    const e = new Error('Parking space not found');
    e.status = 404;
    throw e;
  }
  if (parkingSpace.owner.toString() !== user._id.toString()) {
    const e = new Error('Not authorized');
    e.status = 403;
    throw e;
  }

  parkingSpace.isDeleted = true;
  parkingSpace.deletedAt = new Date();
  await parkingSpace.save();

  return { message: 'Parking space removed' };
}

/**
 * Get a Single Parking Space by ID.
 */
export async function getParkingSpaceById({ id, protocol, host }) {
  const parkingSpace = await ParkingSpace.findById(id).populate('owner', 'name');
  if (!parkingSpace || parkingSpace.isDeleted) {
    const e = new Error('Parking space not found');
    e.status = 404;
    throw e;
  }

  const obj = parkingSpace.toObject();
  if (Array.isArray(obj.photos)) {
    const now = new Date();
    if (obj.registrationType === 'duration' && obj.endDateTime && new Date(obj.endDateTime) < now) {
      await ParkingSpace.findByIdAndUpdate(obj._id, {
        isOnline: false,
        isExpired: true
      });

      obj.isOnline = false;
      obj.isExpired = true;
    }

    obj.photos = parkingMediaService.normalizePhotoUrls(obj.photos, protocol, host);
  }

  // Was: 4 separate getAvailability() calls (1 total + 1 per vehicle type),
  // each running its own pair of Booking/Reservation countDocuments — 8
  // queries just for availability, on top of the findById/populate/config
  // fetch (11 total per request). Measured (docs/performance/API_PERFORMANCE_REPORT.md
  // §21): that count stays flat across concurrency levels while pool checkout
  // wait does not — 11 sequential round-trips per request is what exhausts
  // the connection pool under load (250ms at c=1 -> 100% timeouts at c=50),
  // not any single slow query (all sub-100ms in isolation) and not query
  // count growing with load. getAvailabilityForSpaces() already exists and is
  // already proven correct for exactly this computation (parkingSearch.service.js
  // has used it since the earlier N+1 fix) — it batches the same booked/held
  // counts into 2 aggregate queries regardless of how many spaces or vehicle
  // types are asked for. Passing a single-element array reuses it here.
  // Every value below is computed by the identical capacity/occupied/reserved
  // math (getCapacity + resolveReserve + the same occupiedMatch filter) as
  // the calls this replaces — see availabilityService.js. Response shape is
  // unchanged: obj.availableSpots and obj.availableVehicleSpots are set
  // exactly as before, just sourced from one batched call instead of four.
  const config = await SystemConfig.findOne();
  const availabilityMap = await getAvailabilityForSpaces([parkingSpace], { config });
  const avail = availabilityMap.get(parkingSpace._id.toString());
  obj.availableSpots = avail ? avail.available : 0;

  obj.availableVehicleSpots = {};
  for (const type of VEHICLE_TYPES) {
    const total = parkingSpace.vehicleSpots?.[type] || 0;
    if (!total) {
      obj.availableVehicleSpots[type] = 0;
      continue;
    }
    obj.availableVehicleSpots[type] = avail ? avail.vehicleAvailability[type] : 0;
  }

  return obj;
}

/**
 * Get Parking Spaces owned by the authenticated user.
 */
export async function getMyParkingSpaces({ user, query, protocol, host }) {
  const { startTime, endTime, startDate, endDate, vehicleType } = query;

  const parkingSpaces = await ParkingSpace.find({
    owner: user._id,
    isDeleted: { $ne: true }
  }).sort('-createdAt');

  let parsedStart = null;
  let parsedEnd = null;

  if (startTime && endTime) {
    parsedStart = new Date(startTime);
    parsedEnd = new Date(endTime);

    if (isNaN(parsedStart) || isNaN(parsedEnd) || parsedEnd <= parsedStart) {
      const e = new Error('Invalid startTime or endTime');
      e.status = 400;
      throw e;
    }
  } else if (startDate && endDate) {
    parsedStart = new Date(startDate);
    parsedStart.setHours(0, 0, 0, 0);

    parsedEnd = new Date(endDate);
    parsedEnd.setHours(23, 59, 59, 999);

    if (isNaN(parsedStart) || isNaN(parsedEnd) || parsedEnd <= parsedStart) {
      const e = new Error('Invalid startDate or endDate');
      e.status = 400;
      throw e;
    }
  }

  let normalized = await Promise.all(
    parkingSpaces.map(async (ps) => {
      const obj = ps.toObject();

      const checkDate = parsedStart || new Date();
      const appliedSpots = getApplicableSpots(ps, checkDate);

      let totalSpots;
      if (vehicleType && ps.vehicleSpots && ps.vehicleSpots[vehicleType]) {
        totalSpots = ps.vehicleSpots[vehicleType];
      } else {
        totalSpots = appliedSpots || Number(ps.totalSpots || 0);
      }

      const overrideBase = appliedSpots === Number(ps.totalSpots)
        ? ps
        : { ...ps.toObject(), totalSpots: appliedSpots };
      const avail = await getAvailability(overrideBase, {
        vehicleType: vehicleType || null,
        start: parsedStart || undefined,
        end: parsedEnd || undefined,
      });
      obj.availableSpots = avail ? avail.availableForWalkIn : 0;

      obj.selectedVehicleType = vehicleType;
      obj.totalVehicleSpots = totalSpots;
      obj.vehicleSpots = ps.vehicleSpots || null;

      const now = new Date();
      if (obj.registrationType === 'duration' && obj.endDateTime && new Date(obj.endDateTime) < now) {
        await ParkingSpace.findByIdAndUpdate(obj._id, {
          isOnline: false,
          isExpired: true
        });

        obj.isOnline = false;
        obj.isExpired = true;
      }

      obj.photos = parkingMediaService.normalizePhotoUrls(obj.photos, protocol, host);

      return obj;
    })
  );

  if (parsedStart && parsedEnd) {
    normalized = normalized.filter(space => space.availableSpots > 0);
  }

  return normalized;
}

export default {
  getApplicableSpots,
  getParkingSpaceAvailability,
  setOnlineStatus,
  updateParkingSlots,
  registerParkingSpace,
  updateParkingSpace,
  deleteParkingSpace,
  getParkingSpaceById,
  getMyParkingSpaces,
};
