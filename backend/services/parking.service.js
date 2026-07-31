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
  if (Array.isArray(psObj.photos)) {
    psObj.photos = psObj.photos.map(p =>
      p?.startsWith('http') ? p : p?.startsWith('/') ? `${protocol}://${host}${p}` : `${protocol}://${host}/uploads/${p}`
    );
  }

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
  if (Array.isArray(psObj.photos)) {
    psObj.photos = psObj.photos.map(p =>
      p?.startsWith('http') ? p : p?.startsWith('/') ? `${protocol}://${host}${p}` : `${protocol}://${host}/uploads/${p}`
    );
  }

  return { message: 'Parking slots updated successfully', parkingSpace: psObj };
}

// =============================================================================
// SESSION 2: PARKING CRUD SERVIC