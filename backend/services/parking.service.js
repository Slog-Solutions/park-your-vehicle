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
import * as parkingCacheService from './parkingCache.service.js';

function parseJSONField(val) {
  if (!val) return [];
  if (typeof val === 'string') {
    try {
      return JSON.parse(val);
    } catch {
      return val;
    }
  }
  return val;
}

function validateOverrides(pricingOverrides, slotOverrides) {
  if (pricingOverrides && !Array.isArray(pricingOverrides)) {
    const e = new Error("pricingOverrides must be an array");
    e.status = 400;
    throw e;
  }
  if (Array.isArray(pricingOverrides)) {
    for (const p of pricingOverrides) {
      if (!p.type) throw new Error("pricingOverride type required");
      if (p.type === "day_of_week" && !Array.isArray(p.daysOfWeek)) {
        throw new Error("daysOfWeek must be array");
      }
      if (p.type === "date_range" && (!p.startDateTime || !p.endDateTime)) {
        throw new Error("date range requires start & end");
      }
    }
  }
  if (Array.isArray(slotOverrides)) {
    for (const s of slotOverrides) {
      if (!s.totalSpots) throw new Error("slotOverride totalSpots required");
      if (s.type === "day_of_week" && !Array.isArray(s.daysOfWeek)) {
        throw new Error("slotOverride daysOfWeek must be array");
      }
    }
  }
}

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
 * Calculates applicable pricing structure based on date range or day of week overrides.
 * @param {Object} parking - Parking space object or document
 * @param {Date|string} date - Date to evaluate pricing overrides for
 * @returns {Object} Applicable pricing structure
 */
export function getApplicablePricing(parking, date) {
  if (!parking) return null;
  const d = new Date(date);
  const day = d.getDay();

  // 1. Date range (highest priority)
  const dateOverride = parking.pricingOverrides?.find(p =>
    p.type === "date_range" &&
    new Date(p.startDateTime) <= d &&
    new Date(p.endDateTime) >= d
  );

  if (dateOverride?.pricing) return dateOverride.pricing;

  // 2. Day of week
  const dayOverride = parking.pricingOverrides?.find(p =>
    p.type === "day_of_week" &&
    p.daysOfWeek?.includes(day)
  );

  if (dayOverride?.pricing) return dayOverride.pricing;

  // 3. Default
  return parking.pricing;
}

/**
 * Normalizes overridePricing so it contains both rate and slabs for hourly, and vehicle-level day rates.
 * @param {Object} overridePricing
 * @returns {Object} Normalized pricing object
 */
export function normalizeOverridePricing(overridePricing) {
  if (!overridePricing || typeof overridePricing !== 'object') return overridePricing;
  const normalized = { ...overridePricing };

  if (normalized.hourly && typeof normalized.hourly === 'object') {
    const hourly = { ...normalized.hourly };
    for (const vt of ['twoWheeler', 'fourWheeler', 'heavyWheeler']) {
      const vtData = hourly[vt];
      if (vtData && typeof vtData === 'object') {
        const rate = typeof vtData.rate === 'number'
          ? vtData.rate
          : (Array.isArray(vtData.slabs) && vtData.slabs[0]?.price) || 0;
        const slabs = Array.isArray(vtData.slabs) && vtData.slabs.length > 0
          ? vtData.slabs
          : [{ fromHour: 0, toHour: 24, price: rate, type: 'increment' }];
        hourly[vt] = {
          rate,
          slabs,
        };
      }
    }
    normalized.hourly = hourly;
  }

  if (normalized.day && typeof normalized.day === 'object') {
    const day = { ...normalized.day };
    const flatRate = typeof day.rate === 'number' ? day.rate : undefined;
    for (const vt of ['twoWheeler', 'fourWheeler', 'heavyWheeler']) {
      if (typeof day[vt] !== 'number' && flatRate !== undefined) {
        day[vt] = flatRate;
      }
    }
    normalized.day = day;
  }

  return normalized;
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

  if (parkingSpace.slotMode && parkingSpace.slotMode !== 'none') {
    const err = new Error('Slot count is managed by the parking layout. Edit the layout and publish it to change slots.');
    err.status = 409;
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
    parkingType: ['government', 'private', 'home'].includes(parkingType) ? parkingType : 'private',
    walkInReservePercent: body.walkInReservePercent !== undefined && body.walkInReservePercent !== null && body.walkInReservePercent !== ''
      ? Number(body.walkInReservePercent)
      : undefined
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

  const isOwner = parkingSpace.owner.toString() === user._id.toString();
  const isAdmin = ['admin', 'superAdmin', 'superadmin'].includes(user.role);
  if (!isOwner && !isAdmin) {
    const e = new Error('Not authorized');
    e.status = 403;
    throw e;
  }

  // slotMode only changes via the layout endpoints. Once a layout is
  // published, capacity comes from the drawn slots, so ignore manual counts.
  delete body.slotMode;
  if (parkingSpace.slotMode && parkingSpace.slotMode !== 'none') {
    delete body.totalSpots;
    delete body.vehicleSpots;
  }

  const newRegistrationType = body.registrationType || parkingSpace.registrationType;

  // 1. Parse stringified JSON fields if any
  if (body.pricing && typeof body.pricing === "string") {
    try {
      body.pricing = JSON.parse(body.pricing);
    } catch {
      const e = new Error("Invalid pricing JSON");
      e.status = 400;
      throw e;
    }
  }

  // 2. Handle specific Date-based pricing override (date or startDate & endDate)
  const targetDate = body.date || body.selectedDate;
  const hasDateOverride = Boolean(targetDate || (body.startDate && body.endDate));

  if (hasDateOverride) {
    const rawStart = body.startDate || targetDate;
    const rawEnd = body.endDate || targetDate;

    let overrideStart = new Date(rawStart);
    let overrideEnd = new Date(rawEnd);

    if (typeof rawStart === 'string' && !rawStart.includes('T')) {
      overrideStart = new Date(`${rawStart}T00:00:00.000Z`);
    }
    if (typeof rawEnd === 'string' && !rawEnd.includes('T')) {
      overrideEnd = new Date(`${rawEnd}T23:59:59.999Z`);
    }

    if (isNaN(overrideStart.getTime()) || isNaN(overrideEnd.getTime())) {
      const e = new Error("Invalid date format for selected date pricing");
      e.status = 400;
      throw e;
    }

    if (overrideEnd < overrideStart) {
      const e = new Error("endDate must be greater than or equal to startDate");
      e.status = 400;
      throw e;
    }

    let overridePricing = body.overridePricing || body.pricing;
    if (typeof overridePricing === "string") {
      try {
        overridePricing = JSON.parse(overridePricing);
      } catch {
        const e = new Error("Invalid override pricing JSON");
        e.status = 400;
        throw e;
      }
    }

    let existingOverrides = Array.isArray(parkingSpace.pricingOverrides)
      ? [...parkingSpace.pricingOverrides]
      : [];

    const targetStartMs = overrideStart.getTime();
    const targetEndMs = overrideEnd.getTime();
    existingOverrides = existingOverrides.filter((o) => {
      if (o.type !== "date_range") return true;
      const oStartMs = new Date(o.startDateTime).getTime();
      const oEndMs = new Date(o.endDateTime).getTime();
      return !(oStartMs === targetStartMs && oEndMs === targetEndMs);
    });

    if (body.action !== "remove" && body.action !== "delete" && overridePricing) {
      existingOverrides.push({
        type: "date_range",
        startDateTime: overrideStart,
        endDateTime: overrideEnd,
        pricing: normalizeOverridePricing(overridePricing),
      });
    }

    body.pricingOverrides = existingOverrides;
    delete body.pricing;
    delete body.overridePricing;
    delete body.date;
    delete body.selectedDate;
    delete body.startDate;
    delete body.endDate;
    delete body.action;
  }

  // 3. Handle singular pricingOverride object
  if (body.pricingOverride) {
    let po = body.pricingOverride;
    if (typeof po === "string") {
      try {
        po = JSON.parse(po);
      } catch {
        const e = new Error("Invalid pricingOverride JSON");
        e.status = 400;
        throw e;
      }
    }

    const type = po.type || "date_range";
    let pStart = po.startDateTime ? new Date(po.startDateTime) : (po.date ? new Date(po.date) : null);
    let pEnd = po.endDateTime ? new Date(po.endDateTime) : (po.date ? new Date(po.date) : null);

    if (po.date && typeof po.date === "string" && !po.date.includes("T")) {
      pStart = new Date(`${po.date}T00:00:00.000Z`);
      pEnd = new Date(`${po.date}T23:59:59.999Z`);
    }

    if (type === "date_range" && (!pStart || !pEnd || isNaN(pStart.getTime()) || isNaN(pEnd.getTime()) || pEnd < pStart)) {
      const e = new Error("date_range pricingOverride requires valid startDateTime and endDateTime");
      e.status = 400;
      throw e;
    }

    let existingOverrides = Array.isArray(parkingSpace.pricingOverrides)
      ? [...parkingSpace.pricingOverrides]
      : [];

    if (type === "date_range") {
      const pStartMs = pStart.getTime();
      const pEndMs = pEnd.getTime();
      existingOverrides = existingOverrides.filter((o) => {
        if (o.type !== "date_range") return true;
        return !(new Date(o.startDateTime).getTime() === pStartMs && new Date(o.endDateTime).getTime() === pEndMs);
      });
    }

    if (po.action !== "remove" && po.action !== "delete") {
      existingOverrides.push({
        type,
        startDateTime: pStart,
        endDateTime: pEnd,
        daysOfWeek: Array.isArray(po.daysOfWeek) ? po.daysOfWeek : [],
        pricing: po.pricing || {},
      });
    }

    body.pricingOverrides = existingOverrides;
    delete body.pricingOverride;
  }

  // 4. Handle full pricingOverrides array
  if (body.pricingOverrides !== undefined) {
    const pricingOverridesParsed = parseJSONField(body.pricingOverrides);
    validateOverrides(pricingOverridesParsed);

    body.pricingOverrides = pricingOverridesParsed.map((p) => {
      let start = p.startDateTime ? new Date(p.startDateTime) : (p.date ? new Date(p.date) : null);
      let end = p.endDateTime ? new Date(p.endDateTime) : (p.date ? new Date(p.date) : null);

      if (p.date && typeof p.date === "string" && !p.date.includes("T")) {
        start = new Date(`${p.date}T00:00:00.000Z`);
        end = new Date(`${p.date}T23:59:59.999Z`);
      }

      if (p.type === "date_range") {
        if (!start || !end || isNaN(start.getTime()) || isNaN(end.getTime()) || end < start) {
          const e = new Error("Invalid startDateTime or endDateTime in pricingOverrides");
          e.status = 400;
          throw e;
        }
      }

      return {
        type: p.type,
        startDateTime: start,
        endDateTime: end,
        daysOfWeek: Array.isArray(p.daysOfWeek) ? p.daysOfWeek : [],
        pricing: p.pricing || {}
      };
    });
  }

  // 5. Handle remove override by date
  if (body.removePricingDate) {
    const rmDate = new Date(body.removePricingDate);
    if (!isNaN(rmDate.getTime())) {
      let existingOverrides = Array.isArray(parkingSpace.pricingOverrides)
        ? [...parkingSpace.pricingOverrides]
        : [];
      const rmTime = rmDate.getTime();
      existingOverrides = existingOverrides.filter(o => {
        if (o.type !== 'date_range') return true;
        const oStart = new Date(o.startDateTime).getTime();
        const oEnd = new Date(o.endDateTime).getTime();
        return !(rmTime >= oStart && rmTime <= oEnd);
      });
      body.pricingOverrides = existingOverrides;
    }
    delete body.removePricingDate;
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

  if (body.walkInReservePercent !== undefined && body.walkInReservePercent !== null && body.walkInReservePercent !== '') {
    const parsed = Number(body.walkInReservePercent);
    if (isNaN(parsed) || parsed < 10 || parsed > 100) {
      const e = new Error('Reserve percentage must be between 10% and 100%');
      e.status = 400;
      throw e;
    }
    body.walkInReservePercent = parsed;
  }

  if (newPhotos && newPhotos.length > 0) {
    const existing = Array.isArray(parkingSpace.photos) ? parkingSpace.photos : [];
    body.photos = [...existing, ...newPhotos];
  }

  if (body.slotOverrides) {
    const slotOverridesParsed = parseJSONField(body.slotOverrides);
    if (!Array.isArray(slotOverridesParsed)) {
      const e = new Error("slotOverrides must be an array");
      e.status = 400;
      throw e;
    }

    body.slotOverrides = slotOverridesParsed.map((s) => {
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

export async function updateReservePercent({ id, user, walkInReservePercent, protocol, host }) {
  const parkingSpace = await ParkingSpace.findById(id);
  if (!parkingSpace || parkingSpace.isDeleted) {
    const e = new Error('Parking space not found');
    e.status = 404;
    throw e;
  }

  const isOwner = parkingSpace.owner.toString() === user._id.toString();
  const isAdmin = ['admin', 'superAdmin', 'superadmin'].includes(user.role);
  if (!isOwner && !isAdmin) {
    const e = new Error('Not authorized to update reserve percentage');
    e.status = 403;
    throw e;
  }

  const parsed = Number(walkInReservePercent);
  if (isNaN(parsed) || parsed < 10 || parsed > 100) {
    const e = new Error('Reserve percentage must be between 10% and 100%');
    e.status = 400;
    throw e;
  }

  parkingSpace.walkInReservePercent = parsed;
  await parkingSpace.save();

  await parkingCacheService.bustParkingSearchCache();

  const updatedObj = parkingSpace.toObject();
  updatedObj.photos = parkingMediaService.normalizePhotoUrls(updatedObj.photos, protocol, host);

  return {
    message: 'Reserve percentage updated successfully',
    walkInReservePercent: parsed,
    parkingSpace: updatedObj
  };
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
export async function getParkingSpaceById({ id, query, protocol, host }) {
  const parkingSpace = await ParkingSpace.findById(id).populate('owner', 'name');
  if (!parkingSpace || parkingSpace.isDeleted) {
    const e = new Error('Parking space not found');
    e.status = 404;
    throw e;
  }

  const obj = parkingSpace.toObject();

  const checkDate = query?.date || query?.startTime || new Date();
  const appliedPricing = getApplicablePricing(parkingSpace, checkDate);
  if (appliedPricing) {
    obj.pricing = appliedPricing;
  }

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

  const sysConfig = await SystemConfig.findOne();
  const defaultPercent = (sysConfig && typeof sysConfig.walkInReservePercent === 'number')
    ? sysConfig.walkInReservePercent
    : 10;

  const availMap = await getAvailabilityForSpaces(parkingSpaces, {
    start: parsedStart || undefined,
    end: parsedEnd || undefined,
    config: sysConfig,
  });

  const now = new Date();

  let normalized = await Promise.all(
    parkingSpaces.map(async (ps) => {
      const obj = ps.toObject();
      const spaceId = ps._id.toString();
      const avail = availMap.get(spaceId);

      const checkDate = parsedStart || new Date();
      const appliedSpots = getApplicableSpots(ps, checkDate);

      let totalSpots;
      if (vehicleType && ps.vehicleSpots && ps.vehicleSpots[vehicleType]) {
        totalSpots = ps.vehicleSpots[vehicleType];
      } else {
        totalSpots = appliedSpots || Number(ps.totalSpots || 0);
      }

      const effectiveReservePercent = typeof ps.walkInReservePercent === 'number'
        ? ps.walkInReservePercent
        : defaultPercent;

      obj.effectiveReservePercent = effectiveReservePercent;
      obj.walkInReservePercent = effectiveReservePercent;

      if (avail) {
        obj.totalCapacity = avail.capacity;
        obj.totalOccupied = avail.occupied;
        obj.reservedSpots = avail.reserved;
        obj.reservedVehicleSpots = avail.vehicleReserved || {
          twoWheeler: 0,
          fourWheeler: 0,
          heavyWheeler: 0,
        };
        obj.occupiedVehicleSpots = avail.vehicleOccupied || {
          twoWheeler: 0,
          fourWheeler: 0,
          heavyWheeler: 0,
        };
        obj.availableSpots = avail.available;
        obj.availableVehicleSpots = avail.vehicleAvailability || {
          twoWheeler: 0,
          fourWheeler: 0,
          heavyWheeler: 0,
        };
        obj.availableSpotsForWalkIn = avail.walkInQuotaAvailable;
        obj.availableVehicleSpotsForWalkIn = avail.vehicleAvailableForWalkIn || {
          twoWheeler: 0,
          fourWheeler: 0,
          heavyWheeler: 0,
        };
        obj.physicalAvailable = avail.availableForWalkIn;
      } else {
        const v2W = Number(ps.vehicleSpots?.twoWheeler || 0);
        const v4W = Number(ps.vehicleSpots?.fourWheeler || 0);
        const vHW = Number(ps.vehicleSpots?.heavyWheeler || 0);
        const hasVSpots = (v2W + v4W + vHW) > 0;

        const res2W = v2W > 0 ? Math.max(1, Math.ceil(v2W * (effectiveReservePercent / 100))) : 0;
        const res4W = v4W > 0 ? Math.max(1, Math.ceil(v4W * (effectiveReservePercent / 100))) : 0;
        const resHW = vHW > 0 ? Math.max(1, Math.ceil(vHW * (effectiveReservePercent / 100))) : 0;
        const resSpots = hasVSpots ? (res2W + res4W + resHW) : Math.max(1, Math.ceil(totalSpots * (effectiveReservePercent / 100)));

        obj.totalCapacity = totalSpots;
        obj.totalOccupied = 0;
        obj.reservedSpots = resSpots;
        obj.reservedVehicleSpots = {
          twoWheeler: res2W,
          fourWheeler: res4W,
          heavyWheeler: resHW,
        };
        obj.occupiedVehicleSpots = { twoWheeler: 0, fourWheeler: 0, heavyWheeler: 0 };
        obj.availableSpots = totalSpots;
        obj.availableVehicleSpots = {
          twoWheeler: v2W,
          fourWheeler: v4W,
          heavyWheeler: vHW,
        };
        obj.availableSpotsForWalkIn = totalSpots;
        obj.availableVehicleSpotsForWalkIn = { ...obj.availableVehicleSpots };
        obj.physicalAvailable = totalSpots;
      }

      obj.selectedVehicleType = vehicleType;
      obj.totalVehicleSpots = totalSpots;
      obj.vehicleSpots = ps.vehicleSpots || null;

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
  updateReservePercent,
  registerParkingSpace,
  updateParkingSpace,
  deleteParkingSpace,
  getParkingSpaceById,
  getMyParkingSpaces,
};
