// backend/services/parkingSearch.service.js
// -----------------------------------------------------------------------------
// Authoritative Search & Discovery Service Layer for Parking Domain (Session 4)
// Restructuring Plan: Phase 3B – Parking Domain
// Governed by: Gate 3B Execution Rules (100% API & Behavior Compatibility)
// -----------------------------------------------------------------------------

import mongoose from 'mongoose';
import ParkingSpace from '../models/ParkingSpace.js';
import Rating from '../models/Rating.js';
import SystemConfig, { getSystemConfigCached } from '../models/SystemConfig.js';
import { getAvailabilityForSpaces, VEHICLE_TYPES } from './availabilityService.js';
import { getApplicableSpots } from './parking.service.js';
import * as parkingMediaService from './parkingMedia.service.js';
import { enrichParkingResultsWithIntelligence } from './parkingIntelligence.service.js';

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
    parkingType,
    page = 1,
    limit = 10
  } = queryParams || {};
  
  const pageNumber = parseInt(page, 10) || 1;
  const limitNumber = parseInt(limit, 10) || 10;
  
  let vehicleType = queryParams?.vehicleType;
  if (vehicleType === 'car') vehicleType = 'fourWheeler';
  if (vehicleType === 'bike') vehicleType = 'twoWheeler';
  if (vehicleType === 'heavy' || vehicleType === 'truck' || vehicleType === 'heavyVehicle') vehicleType = 'heavyWheeler';
  if (vehicleType === 'all' || vehicleType === 'any') vehicleType = null;
  const query = { isDeleted: { $ne: true }, isOnline: true, status: { $in: ['submitted', 'approved', 'active'] } };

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
  const checkDateForOverrides = parsedStart || new Date();
  const config = await getSystemConfigCached();
  const requiresJsFiltering = !!(rating || minPrice || maxPrice);
  const startIndex = (pageNumber - 1) * limitNumber;
  const endIndex = pageNumber * limitNumber;

  let total = 0;
  let totalPages = 0;
  let paginatedSpaces = [];

  if (requiresJsFiltering) {
    const parkings = await ParkingSpace.find(query)
      .select('title location address totalSpots availableSpots vehicleSpots pricing discount pinkParking parkingType amenities photos rating status registrationType startDateTime endDateTime isOnline isExpired createdAt owner lateFeePerHour pricingOverrides slotOverrides walkInReservePercent slotMode')
      .populate('owner', 'name')
      .lean();
    
    // Fetch ratings for ALL to allow JS filtering
    const parkingIds = parkings.map(p => p._id);
    const ratings = await Rating.aggregate([
      { $match: { parkingSpace: { $in: parkingIds } } },
      { $group: { _id: "$parkingSpace", avgRating: { $avg: "$score" }, totalReviews: { $sum: 1 } } }
    ]);
    const ratingMap = {};
    ratings.forEach(r => { ratingMap[r._id.toString()] = { avgRating: r.avgRating, totalReviews: r.totalReviews }; });

    let filtered = parkings.filter(p => {
      if (rating) {
        const ratingInfo = ratingMap[p._id.toString()] || {};
        const avgRating = Number((ratingInfo.avgRating || 0).toFixed(1));
        if (avgRating < Number(rating)) return false;
      }
      if (minPrice || maxPrice) {
        let selectedVehicle = vehicleType || "fourWheeler";
        const appliedPricing = getApplicablePricing(p, checkDateForOverrides);
        const slabs = appliedPricing?.hourly?.[selectedVehicle]?.slabs || [];
        if (!slabs.length) return false;
        const basePrice = Number(slabs[0].price || 0);
        if (minPrice && basePrice < Number(minPrice)) return false;
        if (maxPrice && basePrice > Number(maxPrice)) return false;
      }
      return true;
    });

    filtered.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    total = filtered.length;
    totalPages = Math.ceil(total / limitNumber);
    paginatedSpaces = filtered.slice(startIndex, endIndex);

    // Attach ratingMap so the mapper below can use it
    paginatedSpaces.forEach(p => {
      p._cachedRating = ratingMap[p._id.toString()] || {};
    });

  } else {
    let countQuery = { ...query };
    if (lat && lng) {
      // $near is not allowed in countDocuments. Use $geoWithin with $centerSphere for counting.
      const maxDistance = radius ? parseInt(radius, 10) : 5000;
      countQuery.location = {
        $geoWithin: {
          $centerSphere: [[parseFloat(lng), parseFloat(lat)], maxDistance / 6378137]
        }
      };
    }

    let dbQuery = ParkingSpace.find(query);
    if (!lat || !lng) {
      dbQuery = dbQuery.sort({ createdAt: -1 });
    }

    // Parallelize countDocuments and find query to cut DB round-trip time in half
    const [countResult, spacesResult] = await Promise.all([
      ParkingSpace.countDocuments(countQuery),
      dbQuery
        .select('title location address totalSpots availableSpots vehicleSpots pricing discount pinkParking parkingType amenities photos rating status registrationType startDateTime endDateTime isOnline isExpired createdAt owner lateFeePerHour pricingOverrides slotOverrides walkInReservePercent slotMode')
        .skip(startIndex)
        .limit(limitNumber)
        .populate('owner', 'name')
        .lean()
    ]);

    total = countResult;
    totalPages = Math.ceil(total / limitNumber);
    paginatedSpaces = spacesResult;

    // Parallelize ratings aggregate and availability calculation
    const parkingIds = paginatedSpaces.map(p => p._id);
    const adjustedSpaces = paginatedSpaces.map((p) => {
      const appliedSpots = getApplicableSpots(p, checkDateForOverrides);
      return appliedSpots === p.totalSpots ? p : { ...p, totalSpots: appliedSpots };
    });

    const [ratings, availabilityMap] = await Promise.all([
      Rating.aggregate([
        { $match: { parkingSpace: { $in: parkingIds } } },
        { $group: { _id: "$parkingSpace", avgRating: { $avg: "$score" }, totalReviews: { $sum: 1 } } }
      ]),
      getAvailabilityForSpaces(adjustedSpaces, {
        start: parsedStart || undefined,
        end: parsedEnd || undefined,
        config,
      })
    ]);

    const ratingMap = {};
    ratings.forEach(r => { ratingMap[r._id.toString()] = { avgRating: r.avgRating, totalReviews: r.totalReviews }; });

    paginatedSpaces.forEach(p => {
      p._cachedRating = ratingMap[p._id.toString()] || {};
    });

    // Attach availability map to be used below
    paginatedSpaces._availabilityMap = availabilityMap;
  }

  // 4. Availability Map resolution (if not already computed in the parallel branch above)
  const adjustedSpaces = paginatedSpaces.map((p) => {
    const appliedSpots = getApplicableSpots(p, checkDateForOverrides);
    return appliedSpots === p.totalSpots ? p : { ...p, totalSpots: appliedSpots };
  });

  const availabilityMap = paginatedSpaces._availabilityMap || await getAvailabilityForSpaces(adjustedSpaces, {
    start: parsedStart || undefined,
    end: parsedEnd || undefined,
    config,
  });

  const results = await Promise.all(
    paginatedSpaces.map(async (p) => {
      const out = { ...p };
      const ratingInfo = p._cachedRating || {};
      delete out._cachedRating;

      out.rating = Number((ratingInfo.avgRating || 0).toFixed(1));
      out.totalReviews = ratingInfo.totalReviews || 0;

      // Handle expiry asynchronously in background without blocking response
      const now = new Date();
      if (p.registrationType === 'duration' && p.endDateTime && new Date(p.endDateTime) < now) {
        ParkingSpace.findByIdAndUpdate(p._id, {
          isOnline: false,
          isExpired: true
        }).catch(() => {});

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

  let finalResults = results;
  if (vehicleType) {
    finalResults = finalResults.filter((p) => {
      const spots = p.vehicleSpots;
      if (spots && (Number(spots.twoWheeler || 0) > 0 || Number(spots.fourWheeler || 0) > 0 || Number(spots.heavyWheeler || 0) > 0)) {
        return Number(spots[vehicleType] || 0) > 0;
      }
      const hourly = p.pricing?.hourly?.[vehicleType];
      const day = p.pricing?.day?.[vehicleType];
      const hasHourly = hourly && (typeof hourly === 'number' ? hourly > 0 : (Array.isArray(hourly.slabs) && hourly.slabs.length > 0));
      const hasDay = Number(day || 0) > 0;
      if (hasHourly || hasDay) return true;
      return vehicleType === 'fourWheeler';
    });
  }

  if (parsedStart && parsedEnd && onlyAvailable === 'true') {
    finalResults = results.filter(r => r.availableSpots > 0);
  }

  try {
    finalResults = await enrichParkingResultsWithIntelligence(finalResults, {
      startTime: parsedStart,
      endTime: parsedEnd,
      vehicleType,
      lat,
      lng,
      intent: queryParams?.intent || queryParams?.sortBy,
    });
  } catch (err) {
    // Never fail parking search if ML enrichment errors
  }

  return {
    data: finalResults,
    total: vehicleType ? finalResults.length : total,
    page: pageNumber,
    limit: limitNumber,
    totalPages: vehicleType ? Math.ceil(finalResults.length / limitNumber) : totalPages
  };
}

export default {
  getApplicablePricing,
  getParkingSpaces
};
