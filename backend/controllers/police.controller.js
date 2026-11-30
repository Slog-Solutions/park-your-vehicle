// backend/controllers/police.js
import mongoose from 'mongoose';
import ParkingSpace from '../models/ParkingSpace.js';
import Booking from '../models/Booking.js';
import User from '../models/User.js';
import { getAvailabilityForSpaces, VEHICLE_TYPES } from '../services/availabilityService.js';
import { getCapacity } from '../services/inventoryService.js';
import { logger } from '../utils/logger.js';

/**
 * Get Police Command Dashboard Data
 * Returns all online parking spaces with real-time capacity meters,
 * per-vehicle slot breakdown, and predicted full-time based on recent booking rates.
 */
export const getPoliceDashboard = async (req, res) => {
  try {
    const query = { isDeleted: { $ne: true }, isOnline: true };
    const parkings = await ParkingSpace.find(query).lean();

    if (!parkings || parkings.length === 0) {
      return res.status(200).json({ success: true, data: [] });
    }

    const ids = parkings.map((p) => p._id);

    // Get availability using single source of truth batch availability service
    const availabilityMap = await getAvailabilityForSpaces(parkings);

    // Calculate recent fill rate (bookings created in the last 60 minutes)
    const sixtyMinutesAgo = new Date(Date.now() - 60 * 60 * 1000);
    const recentBookings = await Booking.aggregate([
      {
        $match: {
          parkingSpace: { $in: ids },
          createdAt: { $gte: sixtyMinutesAgo },
          status: { $nin: ['cancelled', 'rejected'] },
        },
      },
      {
        $group: {
          _id: {
            space: '$parkingSpace',
            vehicleType: '$vehicleType',
          },
          count: { $sum: 1 },
        },
      },
    ]);

    const rateMap = {};
    const rateMapByVehicle = {};
    recentBookings.forEach((r) => {
      const spaceId = r._id.space?.toString();
      const vt = r._id.vehicleType;
      if (!spaceId) return;
      rateMap[spaceId] = (rateMap[spaceId] || 0) + r.count;
      if (vt) {
        if (!rateMapByVehicle[spaceId]) rateMapByVehicle[spaceId] = {};
        rateMapByVehicle[spaceId][vt] = r.count;
      }
    });

    const enrichedParkings = parkings.map((p) => {
      const spaceId = p._id.toString();
      const avail = availabilityMap.get(spaceId) || {
        capacity: p.totalSpots || 0,
        occupied: 0,
        reserved: 0,
        available: p.totalSpots || 0,
        vehicleAvailability: { twoWheeler: 0, fourWheeler: 0, heavyWheeler: 0 },
      };

      // Per-vehicle capacity breakdown with accurate per-vehicle prediction
      const vehicleBreakdown = {};
      let totalOccupiedSum = 0;
      let totalCapacitySum = 0;
      let totalAvailableSum = 0;

      for (const vt of VEHICLE_TYPES) {
        const totalVt = getCapacity(p, vt) || 0;
        const availableVt = avail.vehicleAvailability?.[vt] !== undefined ? avail.vehicleAvailability[vt] : totalVt;
        const occupiedVt = Math.max(0, totalVt - availableVt);
        const capacityPercentVt = totalVt > 0 ? Math.min(100, Math.max(0, Math.round((occupiedVt / totalVt) * 100))) : 0;

        // Per-vehicle prediction
        const rateVt = rateMapByVehicle[spaceId]?.[vt] || 0;
        let estMinutesVt = null;
        let statusTextVt = 'Not Filling';

        if (totalVt > 0 && availableVt <= 0) {
          estMinutesVt = 0;
          statusTextVt = 'FULL';
        } else if (rateVt > 0 && availableVt > 0) {
          estMinutesVt = Math.max(1, Math.round((availableVt / rateVt) * 60));
          statusTextVt = `Likely Full in ${estMinutesVt} min`;
        }

        vehicleBreakdown[vt] = {
          total: totalVt,
          available: availableVt,
          occupied: occupiedVt,
          capacityPercent: capacityPercentVt,
          estimatedFullMinutes: estMinutesVt,
          statusText: statusTextVt,
        };

        totalOccupiedSum += occupiedVt;
        totalCapacitySum += totalVt;
        totalAvailableSum += availableVt;
      }

      // Accurate overall capacity: use sum of vehicle spots if greater than stored totalSpots
      const capacity = Math.max(getCapacity(p, null) || 0, totalCapacitySum, p.totalSpots || 1);
      const available = totalCapacitySum > 0 ? totalAvailableSum : (avail.available !== undefined ? avail.available : capacity);
      const occupied = Math.max(0, capacity - available);
      const capacityPercent = Math.min(100, Math.max(0, Math.round((occupied / capacity) * 100)));

      // Calculate overall fill time prediction
      const recentRate = rateMap[spaceId] || 0; // bookings per hour
      let estimatedFullMinutes = null;
      let statusText = 'Not Filling';

      if (available <= 0) {
        estimatedFullMinutes = 0;
        statusText = 'FULL';
      } else if (recentRate > 0) {
        estimatedFullMinutes = Math.max(1, Math.round((available / recentRate) * 60));
        statusText = `Likely Full in ${estimatedFullMinutes} min`;
      }

      return {
        _id: p._id,
        title: p.title || 'Parking Space',
        address: p.address || {},
        location: p.location || { type: 'Point', coordinates: [0, 0] },
        totalSpots: capacity,
        availableSpots: available,
        occupiedSpots: occupied,
        capacityPercent,
        vehicleBreakdown,
        estimatedFullMinutes,
        statusText,
        recentFillRatePerHour: recentRate,
        pinkParking: !!p.pinkParking,
        parkingType: p.parkingType || 'private',
      };
    });

    // Sort by capacityPercent descending (most occupied / critical parkings first)
    enrichedParkings.sort((a, b) => b.capacityPercent - a.capacityPercent);

    return res.status(200).json({ success: true, data: enrichedParkings });
  } catch (error) {
    logger.error('[getPoliceDashboard] error:', error);
    return res.status(500).json({ success: false, message: 'Failed to load police dashboard data', error: error.message });
  }
};

/**
 * Get All Police Officers
 * Returns list of officers with last known GPS coordinates and status.
 * Auto-marks officers offline if lastLocationAt is older than 3 minutes.
 */
export const getOfficers = async (req, res) => {
  try {
    const officers = await User.find({
      isPolice: true,
      isDeletedAccount: { $ne: true },
    })
      .select('name email phone policeData onlineStatus')
      .lean();

    const now = Date.now();
    const STALE_THRESHOLD_MS = 3 * 60 * 1000; // 3 minutes

    const formattedOfficers = officers.map((off) => {
      const pData = off.policeData || {};
      let effectiveStatus = pData.status || 'available';

      // Check staleness on read
      if (!pData.lastLocationAt || now - new Date(pData.lastLocationAt).getTime() > STALE_THRESHOLD_MS) {
        effectiveStatus = 'offline';
      }

      return {
        _id: off._id,
        name: off.name || 'Officer',
        email: off.email || '',
        phone: off.phone || '',
        badgeId: pData.badgeId || null,
        status: effectiveStatus,
        lastLocation: pData.lastLocation || { type: 'Point', coordinates: [0, 0] },
        lastLocationAt: pData.lastLocationAt || null,
      };
    });

    return res.status(200).json({ success: true, data: formattedOfficers });
  } catch (error) {
    logger.error('[getOfficers] error:', error);
    return res.status(500).json({ success: false, message: 'Failed to fetch police officers', error: error.message });
  }
};

/**
 * Update Calling Officer's GPS Location
 */
export const updateLocation = async (req, res) => {
  try {
    const { lat, lng } = req.body;
    const latNum = Number(lat);
    const lngNum = Number(lng);

    if (!Number.isFinite(latNum) || !Number.isFinite(lngNum) || latNum < -90 || latNum > 90 || lngNum < -180 || lngNum > 180) {
      return res.status(400).json({ success: false, message: 'Invalid coordinates provided' });
    }

    const user = await User.findById(req.user._id);
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    if (!user.policeData) {
      user.policeData = {};
    }

    user.policeData.lastLocation = {
      type: 'Point',
      coordinates: [lngNum, latNum],
    };
    user.policeData.lastLocationAt = new Date();

    await user.save({ validateModifiedOnly: true });

    return res.status(200).json({
      success: true,
      message: 'Location updated successfully',
      data: {
        coordinates: [lngNum, latNum],
        lastLocationAt: user.policeData.lastLocationAt,
      },
    });
  } catch (error) {
    logger.error('[updateLocation] error:', error);
    return res.status(500).json({ success: false, message: 'Failed to update location', error: error.message });
  }
};

/**
 * Update Calling Officer's Status
 */
export const updateStatus = async (req, res) => {
  try {
    const { status } = req.body;
    const validStatuses = ['available', 'patrolling', 'busy', 'offline'];

    if (!status || !validStatuses.includes(status)) {
      return res.status(400).json({
        success: false,
        message: `Invalid status. Allowed values: ${validStatuses.join(', ')}`,
      });
    }

    const user = await User.findById(req.user._id);
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    if (!user.policeData) {
      user.policeData = {};
    }

    user.policeData.status = status;

    await user.save({ validateModifiedOnly: true });

    return res.status(200).json({
      success: true,
      message: 'Status updated successfully',
      status: user.policeData.status,
    });
  } catch (error) {
    logger.error('[updateStatus] error:', error);
    return res.status(500).json({ success: false, message: 'Failed to update status', error: error.message });
  }
};
