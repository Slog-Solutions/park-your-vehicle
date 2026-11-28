// controllers/parking.js
import * as parkingService from '../services/parking.service.js';
import { getLiveStatus, slotsEnabled } from '../services/slot.service.js';
import * as parkingMediaService from '../services/parkingMedia.service.js';
import * as parkingSearchService from '../services/parkingSearch.service.js';
import * as parkingCacheService from '../services/parkingCache.service.js';
import { clearCachePattern } from '../middlewares/cache.js';
import Booking from '../models/Booking.js';
import ParkingSpace from '../models/ParkingSpace.js';
import { logger } from '../utils/logger.js';
/**
 * Helper to make accessible photo URL from multer file object or stored filename.
 */
// Register Parking Space
export const registerParkingSpace = async (req, res) => {
  if (!req.user) {
    return res.status(401).json({ message: 'User not authenticated' });
  }

  try {
    const photos = await parkingMediaService.processUploadedPhotos(req);


    const result = await parkingService.registerParkingSpace({
      userId: req.user._id,
      body: req.body,
      photos,
      protocol: req.protocol,
      host: req.get('host')
    });
    
    // Bust cache on new parking space
    await parkingCacheService.bustParkingSearchCache();
    if (req.params?.id) { await clearCachePattern(`*${req.params.id}*`); }
    
    res.status(201).json(result);
  } catch (error) {
    if (error.status) {
      return res.status(error.status).json({ message: error.message });
    }
    logger.error('Error registering parking space:', error.message);
    res.status(500).json({ message: 'Failed to register parking space', error: error.message });
  }
};

// Get Availability
export const getParkingSpaceAvailability = async (req, res) => {
  const { id: spaceId } = req.params;

  if (!req.user) return res.status(401).json({ message: 'User not authenticated' });

  try {
    const result = await parkingService.getParkingSpaceAvailability(spaceId);
    res.status(200).json(result);
  } catch (error) {
    if (error.status === 404) {
      return res.status(404).json({ message: error.message });
    }
    logger.error('Error fetching availability:', error.message);
    res.status(500).json({ message: 'Failed to fetch availability', error: error.message });
  }
};

//  update parking space along with duration
export const updateParkingSpace = async (req, res) => {
  try {
    const newPhotos = await parkingMediaService.processUploadedPhotos(req);

    const updatedObj = await parkingService.updateParkingSpace({
      id: req.params.id,
      user: req.user,
      body: req.body,
      newPhotos,
      protocol: req.protocol,
      host: req.get('host')
    });

    // Bust cache on update
    await parkingCacheService.bustParkingSearchCache();
    if (req.params?.id) { await clearCachePattern(`*${req.params.id}*`); }

    res.json(updatedObj);
  } catch (error) {
    if (error.status) {
      return res.status(error.status).json({ message: error.message });
    }
    logger.error(error);
    res.status(500).json({ message: 'Failed to update parking space' });
  }
};

// Set Online Status
export const setOnlineStatus = async (req, res) => {
  try {
    if (!req.user) return res.status(401).json({ message: 'Not authorized, user missing' });

    const { isOnline } = req.body;
    if (typeof isOnline !== 'boolean') {
      return res.status(400).json({ message: 'isOnline must be boolean' });
    }

    const id = req.params.id;
    const protocol = req.protocol;
    const host = req.get('host');

    const result = await parkingService.setOnlineStatus({ id, user: req.user, isOnline, protocol, host });
    
    // Bust cache on status change
    await parkingCacheService.bustParkingSearchCache();
    if (req.params?.id) { await clearCachePattern(`*${req.params.id}*`); }

    return res.json(result);
  } catch (error) {
    if (error.status) {
      return res.status(error.status).json({ message: error.message });
    }
    logger.error('Error setting online status', error);
    return res.status(500).json({ message: 'Failed to set online status' });
  }
};

// Delete Parking Space (Soft Delete)
export const deleteParkingSpace = async (req, res) => {
  try {
    const result = await parkingService.deleteParkingSpace({
      id: req.params.id,
      user: req.user
    });

    // Bust cache on delete
    await parkingCacheService.bustParkingSearchCache();
    if (req.params?.id) { await clearCachePattern(`*${req.params.id}*`); }

    res.json(result);
  } catch (error) {
    if (error.status) {
      return res.status(error.status).json({ message: error.message });
    }
    logger.error(error);
    res.status(500).json({ message: 'Failed to delete parking space' });
  }
};

// Get All Parking Spaces (with optional geo + time filter)
export const getParkingSpaces = async (req, res) => {
  try {
    const results = await parkingCacheService.getParkingSpacesCached({
      query: req.query,
      protocol: req.protocol,
      host: req.get('host')
    });
    res.json(results);
  } catch (err) {
    if (err.status) {
      return res.status(err.status).json({ message: err.message });
    }
    logger.error('[getParkingSpaces] error:', err);
    res.status(500).json({ message: 'Failed to fetch parking spaces', error: err.message });
  }
};

// Custom Endpoint: Get Parking Spaces Filtered by Vehicle Type (car, bike, heavy, all)
export const getParkingSpacesByVehicle = async (req, res) => {
  try {
    const results = await parkingCacheService.getParkingSpacesCached({
      query: req.query,
      protocol: req.protocol,
      host: req.get('host')
    });
    res.json(results);
  } catch (err) {
    if (err.status) {
      return res.status(err.status).json({ message: err.message });
    }
    logger.error('[getParkingSpacesByVehicle] error:', err);
    res.status(500).json({ message: 'Failed to fetch parking spaces by vehicle', error: err.message });
  }
};

// Get Single Parking Space
export const getParkingSpaceById = async (req, res) => {
  try {
    const obj = await parkingService.getParkingSpaceById({
      id: req.params.id,
      query: req.query,
      protocol: req.protocol,
      host: req.get('host')
    });
    res.json(obj);
  } catch (error) {
    if (error.status) {
      return res.status(error.status).json({ message: error.message });
    }
    res.status(500).json({ message: 'Failed to get parking space', error: error.message });
  }
};

// Get My Parking Spaces
export const getMyParkingSpaces = async (req, res) => {
  try {
    const result = await parkingService.getMyParkingSpaces({
      user: req.user,
      query: req.query,
      protocol: req.protocol,
      host: req.get('host')
    });
    res.json(result);
  } catch (error) {
    if (error.status) {
      return res.status(error.status).json({ message: error.message });
    }
    logger.error(error);
    res.status(500).json({ message: 'Failed to get your parking spaces' });
  }
};

export const updateParkingSlots = async (req, res) => {
  try {
    if (!req.user) return res.status(401).json({ message: 'Not authorized, user missing' });

    const { totalSpots } = req.body;
    if (typeof totalSpots !== 'number' || totalSpots < 1) {
      return res.status(400).json({ message: 'totalSpots must be a number greater than 0' });
    }

    const id = req.params.id;
    const protocol = req.protocol;
    const host = req.get('host');

    const result = await parkingService.updateParkingSlots({ id, user: req.user, totalSpots, protocol, host });
    return res.json(result);
  } catch (error) {
    if (error.status) {
      return res.status(error.status).json({ message: error.message });
    }
    logger.error('Error updating parking slots', error);
    return res.status(500).json({ message: 'Failed to update parking slots' });
  }
};

export const updateReservePercent = async (req, res) => {
  try {
    if (!req.user) return res.status(401).json({ message: 'Not authorized, user missing' });

    const walkInReservePercent = req.body.walkInReservePercent !== undefined 
      ? req.body.walkInReservePercent 
      : req.body.reservePercent;

    if (walkInReservePercent === undefined || walkInReservePercent === null || walkInReservePercent === '') {
      return res.status(400).json({ message: 'walkInReservePercent is required' });
    }

    const result = await parkingService.updateReservePercent({
      id: req.params.id,
      user: req.user,
      walkInReservePercent,
      protocol: req.protocol,
      host: req.get('host'),
    });

    return res.json(result);
  } catch (error) {
    if (error.status) {
      return res.status(error.status).json({ message: error.message });
    }
    logger.error('Error updating reserve percentage:', error);
    return res.status(500).json({ message: error.message || 'Failed to update reserve percentage' });
  }
};

export const updateParkingPricing = async (req, res) => {
  try {
    if (!req.user) return res.status(401).json({ message: 'Not authorized, user missing' });

    const updatedObj = await parkingService.updateParkingSpace({
      id: req.params.id,
      user: req.user,
      body: req.body,
      newPhotos: [],
      protocol: req.protocol,
      host: req.get('host')
    });

    await parkingCacheService.bustParkingSearchCache();
    if (req.params?.id) { await clearCachePattern(`*${req.params.id}*`); }
    res.json(updatedObj);
  } catch (error) {
    if (error.status) {
      return res.status(error.status).json({ message: error.message });
    }
    res.status(500).json({ message: error.message || 'Failed to update parking pricing' });
  }
};

// Get Slot Grid for operator dashboard — returns per-slot status + booker info
export const getSlotGrid = async (req, res) => {
  try {
    if (!req.user) return res.status(401).json({ message: 'Not authorized' });

    const { id: spaceId } = req.params;

    const space = await ParkingSpace.findById(spaceId).lean();
    if (!space) return res.status(404).json({ message: 'Parking space not found' });

    // Authorization: owner (seller), their operator (already swapped to seller by operatorAccess middleware),
    // or a platform admin.
    const ownerId = space.owner?.toString();
    const userId = (req.user._id || req.user.id)?.toString();
    const isAdmin = req.user.isAdmin || req.user.isSuperAdmin || ['admin', 'superadmin'].includes(req.user.role);
    const isAuthorized = isAdmin || ownerId === userId;
    if (!isAuthorized) return res.status(403).json({ message: 'Not authorized to view this parking space' });

    // Spaces with a published layout have real slots — show those.
    if (slotsEnabled(space)) {
      const live = await getLiveStatus({ space, at: req.query.at });
      const STATUS = { free: 'available', arriving: 'reserved', booked: 'booked', occupied: 'booked', overdue: 'overdue', blocked: 'blocked' };
      const levels = [...new Set(live.slots.map((x) => x.levelName))];
      return res.json({
        spaceId,
        title: space.title,
        totalSpots: live.summary.total,
        availableSpots: live.summary.free,
        columns: Math.ceil(Math.sqrt(live.summary.total * 1.5)) || 1,
        slotMode: space.slotMode,
        levels,
        slots: live.slots.map((x, i) => ({
          slotId: x.id,
          slotName: levels.length > 1 ? x.code : x.label,
          levelName: x.levelName,
          index: i,
          status: STATUS[x.status] || 'available',
          bookingInfo: x.booking,
          block: x.block,
        })),
        summary: {
          total: live.summary.total,
          booked: live.summary.occupied + live.summary.overdue,
          reserved: live.summary.arriving,
          blocked: live.summary.blocked,
          available: live.summary.free - live.summary.arriving,
        },
      });
    }


    const totalSpots = space.totalSpots || 0;

    // Find currently active/booked slots
    const now = new Date();
    const activeBookings = await Booking.find({
      parkingSpace: spaceId,
      status: { $in: ['confirmed', 'active', 'accepted', 'overdue'] },
      startTime: { $lte: now },
      $or: [{ endTime: null }, { endTime: { $gte: now } }],
    })
      .select('vehicleNumber customerName contactNumber vehicleType vehicleModel status startTime endTime isPass passType bookingType createdAt')
      .lean();

    // Find reserved (upcoming, not yet started) bookings
    const reservedBookings = await Booking.find({
      parkingSpace: spaceId,
      status: { $in: ['confirmed', 'accepted'] },
      startTime: { $gt: now },
    })
      .select('vehicleNumber customerName contactNumber vehicleType vehicleModel status startTime endTime isPass passType bookingType createdAt')
      .lean();

    // Build slots array — slot names like A1, A2, B1, B2 etc.
    const COLS = Math.ceil(Math.sqrt(totalSpots * 1.5));
    const slots = [];
    for (let i = 0; i < totalSpots; i++) {
      const col = Math.floor(i / COLS);
      const row = i % COLS;
      const rowLabel = String.fromCharCode(65 + col); // A, B, C...
      const slotName = `${rowLabel}${row + 1}`;

      const booking = activeBookings[i] || null;
      const reserved = !booking && reservedBookings[i - activeBookings.length] || null;

      let status = 'available';
      let bookingInfo = null;

      if (booking) {
        status = booking.status === 'overdue' ? 'overdue' : 'booked';
        bookingInfo = {
          bookingId: booking._id,
          customerName: booking.customerName || 'N/A',
          vehicleNumber: booking.vehicleNumber || 'N/A',
          contactNumber: booking.contactNumber || 'N/A',
          vehicleType: booking.vehicleType || 'N/A',
          vehicleModel: booking.vehicleModel || '',
          status: booking.status,
          startTime: booking.startTime,
          endTime: booking.endTime,
          isPass: booking.isPass,
          passType: booking.passType,
          bookingType: booking.bookingType,
        };
      } else if (reserved) {
        status = 'reserved';
        bookingInfo = {
          bookingId: reserved._id,
          customerName: reserved.customerName || 'N/A',
          vehicleNumber: reserved.vehicleNumber || 'N/A',
          contactNumber: reserved.contactNumber || 'N/A',
          vehicleType: reserved.vehicleType || 'N/A',
          vehicleModel: reserved.vehicleModel || '',
          status: reserved.status,
          startTime: reserved.startTime,
          endTime: reserved.endTime,
          isPass: reserved.isPass,
          passType: reserved.passType,
          bookingType: reserved.bookingType,
        };
      }

      slots.push({ slotName, index: i, status, bookingInfo });
    }

    return res.json({
      spaceId,
      title: space.title,
      totalSpots,
      availableSpots: space.availableSpots,
      columns: COLS,
      slots,
      summary: {
        total: totalSpots,
        booked: activeBookings.length,
        reserved: reservedBookings.length,
        available: totalSpots - activeBookings.length - reservedBookings.length,
      },
    });
  } catch (error) {
    logger.error('Error fetching slot grid:', error);
    return res.status(500).json({ message: 'Failed to fetch slot grid', error: error.message });
  }
};

// Get Parking Space Insights (Historical tracks, driver behaviors, demand level & reliability metrics)
export const getParkingSpaceInsights = async (req, res) => {
  try {
    const { getParkingSpaceInsights } = await import('../services/parkingInsights.service.js');
    const result = await getParkingSpaceInsights({
      spaceId: req.params.id,
      days: req.query.days ? parseInt(req.query.days, 10) : 0,
    });
    return res.status(200).json({ success: true, ...result });
  } catch (error) {
    if (error.status) {
      return res.status(error.status).json({ success: false, message: error.message });
    }
    logger.error('Error fetching parking space insights:', error);
    return res.status(500).json({ success: false, message: error.message || 'Failed to fetch parking space insights' });
  }
};