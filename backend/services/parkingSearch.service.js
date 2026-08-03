// backend/services/parkingSearch.service.js
// -----------------------------------------------------------------------------
// Authoritative Search & Discovery Service Layer for Parking Domain (Session 4)
// Restructuring Plan: Phase 3B – Parking Domain
// Governed by: Gate 3B Execution Rules (100% API & Behavior Compatibility)
// -----------------------------------------------------------------------------

import mongoose from 'mongoose';
import ParkingSpace from '../models/ParkingSpace.js';
import Rating from '../models/Rating.js';
import SystemConfig from '../models/SystemConfig.js';
import { getAvailabilityForSpaces, VEHICLE_TYPES } from './availabilityService.js';
import { getApplicableSpots } from './parking.service.js';
import * as parkingMediaService from './parkingMedia.service.js';

/**
 * Calculates applicable pricing slab override based on date range or day of week overrides.
 * @param {Object} parking - Parking space object or document
 * @param {Date|string} date - Date to evaluate pricing overrides for
 * @returns {Object} Applicable pricing structure
 */
export function getApplicablePricing(parking, date) {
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
 * Get all parking spaces with optional geospatial, attribute, time window, pricing, and rating filters.
 */
export async function getParkingSpaces({ query: queryParams, protocol, host }) {
  const {
    lat,
    lng,
    radius,
    startTime,
    endTime,
    onlyAvailable,
    rating,
    amenities,
    minPrice,
    maxPrice,
    minDiscount,
    hasOffer,
    pinkParkingOnly,
    parkingType
  } = queryParams || {};
  let vehicleType = queryParams?.vehicleType;
  const query = { isDeleted: { $ne: true }, isOnline: true };

  if (amenities) {
    const amenitiesArray = amenities.split(',').map(a => a.trim().toLowerCase());
    query.amenities = { $in: amenitiesArray };
  }

  if (minDiscount) {
    query.discount = { $gte: Number(minDiscount) };
  }
  // 🎯 Offer Filter (ANY discount > 0)
  if (hasOffer === "true") {
    query.discount = { $gt: 0 };
  }

  // Pink Parking filter
  if (pinkParkingOnly === 'true') {
    query.pinkParking = true;
  }

  // Parking Type filter: parkingType=government | parkingType=private | parkingType=home
  if (parkingType && ['government', 'private', 'home'].includes(parkingType)) {
    query.parkingType = parkingType;
  }

  if (lat && lng) {
    const maxDistance = radius ? parseInt(radius, 10) : 5000;
    query.location = {
      $near: {
        $geometry: { type: 'Point', coordinates: [parseFloat(lng), parseFloat(lat)] },
        $maxDistance: maxDistance,
      },
    };
  }

  let parsedStart = null, parsedEnd = null;
  if (startTime && endTime) {
    parsedStart = new Date(startTime);
    parsedEnd = new Date(endTime);
    if (isNaN(parsedStart) || isNaN(parsedEnd) || parsedEnd <= parsedStart) {
      const err = new Error('Invalid startTime or endTime');
      err.status = 400;
      throw err;
    }

    query.$or = [
      { registrationType: "permanent" },
      {
        registrationType: "duration",
        startDateTime: { $lt: parsedEnd },
        endDateTime: { $gt: parsedStart }
      }
    ];
  }
  const parkings = await ParkingSpace.find(query).populate('owner', 'name').lean();

  const parkingIds = parkings.map(p => p._id);

  const ratings = await Rating.aggregate([
    { $match: { parkingSpace: { $in: parkingIds } } },
    {
      $group: {
        _id: "$parkingSpace",
        avgRating: { $avg: "$score" },
        totalReviews: { $sum: 1 }
      }
    }
  ]);

  const ratingMap = {};

  ratings.forEach(r => {
    ratingMap[r._id.toString()] = {
      avgRating: r.avgRating,
      totalReviews: r.totalReviews
    };
  });

  const config = await SystemConfig.findOne();

  if (!vehicleType || ["undefined", "null", ""].includes(vehicleType)) {
    vehicleType = null;
  }
  if (vehicleType && !VEHICLE_TYPES.includes(vehicleType)) {
    vehicleType = null;
  }

  const checkDateForOverrides = parsedStart || new Date();
  const adjustedSpaces = parkings.map((p) => {
    const appliedSpots = getApplicableSpots(p, checkDateForOverrides);
    return appliedSpots === p.totalSpots ? p : { ...p, totalSpots: appliedSpots };
  });
  const availabilityMap = await getAvailabilityForSpaces(adjustedSpaces, {
    start: parsedStart || undefined,
    end: parsedEnd || undefined,
    config,
  });

  const results = await Promise.all(
    parkings.map(async (p) => {
      const out = { ...p };
      const ratingInfo = ratingMap[p._id.toString()] || {};

      out.rating = Number((ratingInfo.avgRating || 0).toFixed(1));
      out.totalReviews = ratingInfo.totalReviews || 0;

      // ✅ Handle expiry
      const now = new Date();

      if (p.registrationType === 'duration' && p.endDateTime && new Date(p.endDateTime) < now) {
        await ParkingSpace.findByIdAndUpdate(p._id, {
          isOnline: false,
          isExpired: true
        });

        out.isOnline = false;
        out.isExpired = true;
      }

      // ✅ APPLY SLOT OVERRIDE (CORE FIX)
      const appliedPricing = getApplicablePricing(p, checkDateForOverrides);
      const appliedSpots = getApplicableSpots(p, checkDateForOverrides);

      // ✅ DO NOT overwrite original
      out.pricing = appliedPricing;

      // keep original total
      out.totalSpots = p.totalSpots;

      // new field for override
      out.dynamicTotalSpots = appliedSpots;

      const avail = availabilityMap.get(p._id.toString());
      out.vehicleAvailability = avail ? { ...avail.vehicleAvailability } : { twoWheeler: 0, fourWheeler: 0, heavyWheeler: 0 };
      out.availableVehicleSpots = out.vehicleAvailability;

      if (vehicleType && p.vehicleSpots && p.vehicleSpots[vehicleType]) {
        out.availableSpots = out.vehicleAvailability[vehicleType] ?? 0;
        out.selectedVehicleType = vehicleType;
        out.totalVehicleSpots = p.vehicleSpots[vehicleType];
      } else {
        out.availableSpots = avail ? avail.available : 0;
        out.selectedVehicleType = null;
        out.totalVehicleSpots = null;
      }

      out.photos = parkingMediaService.normalizePhotoUrls(out.photos, protocol, host);
      return out;
    })
  );

  let filtered = results;
  if (minPrice || maxPrice) {
    filtered = filtered.filter(space => {
      let selectedVehicle =
        vehicleType || "fourWheeler";

      // dynamic pricing already assigned:
      const slabs =
        space?.pricing?.hourly?.[selectedVehicle]?.slabs || [];

      if (!slabs.length) return false;

      // use starting hourly price (first slab)
      const basePrice =
        Number(slabs[0].price || 0);

      if (
        minPrice &&
        basePrice < Number(minPrice)
      ) {
        return false;
      }

      if (
        maxPrice &&
        basePrice > Number(maxPrice)
      ) {
        return false;
      }

      return true;
    });
  }
  if (parsedStart && parsedEnd && onlyAvailable === 'true') {
    filtered = results.filter(r => r.availableSpots > 0);
  }

  filtered.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  if (rating) {
    filtered = filtered.filter(r => r.rating >= Number(rating));
  }
  return filtered;
}

export default {
  getApplicablePricing,
  getParkingSpaces
};
