// controllers/parking.js
import mongoose from 'mongoose';
import ParkingSpace from '../models/ParkingSpace.js';
import cloudinary from '../config/cloudinary.js';
import streamifier from 'streamifier';
import fs from 'fs';
import path from 'path';
import BookedSlot from '../models/BookedSlot.js';
import Rating from '../models/Rating.js';
import Booking from '../models/Booking.js';
import SystemConfig from '../models/SystemConfig.js';

// for slot and price override
function getApplicablePricing(parking, date) {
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

function getApplicableSpots(parking, date) {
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

const getReservedSlots = (parkingSpace, capacity, config) => {
  if (capacity <= 1) return 0;
  let reservePercent = parkingSpace.walkInReservePercent;
  let minSlots = 1;
  if (reservePercent === null || reservePercent === undefined) {
    reservePercent = config ? config.globalWalkInReservePercent : 10;
    minSlots = config ? config.globalWalkInReserveMinSlots : 1;
  }
  if (reservePercent > 0) {
    return Math.max(minSlots, Math.round(capacity * (reservePercent / 100)));
  }
  return 0;
};

const getActiveSlotAvailability = async (parkingSpace, vehicleType = null, totalSpotsOverride = null, config = null) => {
  if (!parkingSpace?._id) return 0;
  const allowedVehicleTypes = ['twoWheeler', 'fourWheeler', 'heavyWheeler'];
  const normalizedVehicleType = allowedVehicleTypes.includes(vehicleType) ? vehicleType : null;

  const baseAvailable =
    normalizedVehicleType && parkingSpace.availableVehicleSpots?.[normalizedVehicleType] !== undefined
      ? Number(parkingSpace.availableVehicleSpots[normalizedVehicleType])
      : Number(parkingSpace.availableSpots ?? totalSpotsOverride ?? parkingSpace.totalSpots ?? 0);

  // Counts everything currently occupying a spot right now:
  //  - 'overdue' bookings unconditionally — never checked out, so still
  //    physically occupying regardless of how stale the scheduled endTime
  //    is. This is the case that was missing here: this function drives the
  //    listing/search-card display, and a booking stuck overdue for days was
  //    previously invisible to it entirely — the card would show open slots
  //    that a real booking attempt (holdSlot, which does count 'overdue')
  //    would correctly reject as full.
  //  - active walk-in pay-outs (as before).
  //  - accepted/active scheduled bookings whose window covers right now.
  const now = new Date();
  const occupiedCount = await Booking.countDocuments({
    parkingSpace: parkingSpace._id,
    ...(normalizedVehicleType ? { vehicleType: normalizedVehicleType } : {}),
    $or: [
      { status: 'overdue' },
      { bookingType: 'walkin', paymentMode: 'pay_out', status: 'active' },
      {
        status: { $in: ['accepted', 'active'] },
        paymentStatus: { $in: ['paid', 'pending'] },
        startTime: { $lte: now },
        endTime: { $gte: now },
      },
    ],
  });

  // Calculate walk-in reserved slots
  let reservedSlots = 0;
  const currentTotalSpots = Number(totalSpotsOverride ?? parkingSpace.totalSpots ?? 1);
  if (currentTotalSpots > 1) { // Only reserve if there's more than 1 spot total
    let reservePercent = parkingSpace.walkInReservePercent;
    let minSlots = 1;

    if (reservePercent === null || reservePercent === undefined) {
      if (!config) {
        config = await SystemConfig.findOne();
      }
      reservePercent = config ? config.globalWalkInReservePercent : 10;
      minSlots = config ? config.globalWalkInReserveMinSlots : 1;
    }

    if (reservePercent > 0) {
      reservedSlots = Math.max(minSlots, Math.round(currentTotalSpots * (reservePercent / 100)));
    }
  }

  return Math.max(0, baseAvailable - occupiedCount - reservedSlots);
};

/**
 * Helper to make accessible photo URL from multer file object or stored filename.
 */
function makePhotoUrlFromFile(req, file) {
  if (file.path) {
    if (typeof file.path === 'string' && (file.path.startsWith('/') || file.path.startsWith('http'))) {
      if (file.path.includes('/uploads/') && !file.path.startsWith('/mnt')) {
        return file.path.startsWith('http') ? file.path : `${req.protocol}://${req.get('host')}${file.path}`;
      }
    }
  }

  if (file.filename) {
    return `${req.protocol}://${req.get('host')}/uploads/${file.filename}`;
  }

  if (file.path) {
    const parts = file.path.split(/[\\/]/);
    const filename = parts[parts.length - 1];
    return `${req.protocol}://${req.get('host')}/uploads/${filename}`;
  }

  return null;
}

function makePhotoUrlFromString(req, photoStr) {
  if (!photoStr) return photoStr;
  if (photoStr.startsWith('http://') || photoStr.startsWith('https://')) return photoStr;
  if (photoStr.startsWith('/')) {
    return `${req.protocol}://${req.get('host')}${photoStr}`;
  }
  return `${req.protocol}://${req.get('host')}/uploads/${photoStr}`;
}

/**
 * Upload Buffer to Cloudinary
 */
function uploadBufferToCloudinary(buffer, originalName, folder) {
  return new Promise((resolve, reject) => {
    const opts = {
      folder: folder || process.env.CLOUDINARY_UPLOAD_FOLDER || 'aparkfinder/parking',
      public_id: originalName ? originalName.replace(/\.[^/.]+$/, '') + '-' + Date.now() : undefined,
      overwrite: false,
      resource_type: 'image',
      transformation: [{ quality: 'auto' }, { fetch_format: 'auto' }],
    };

    const uploadStream = cloudinary.uploader.upload_stream(opts, (error, result) => {
      if (error) return reject(error);
      resolve(result);
    });

    streamifier.createReadStream(buffer).pipe(uploadStream);
  });
}

/**
 * Upload local file path to Cloudinary
 */
function uploadFilePathToCloudinary(filePath, originalName, folder) {
  return new Promise((resolve, reject) => {
    const opts = {
      folder: folder || process.env.CLOUDINARY_UPLOAD_FOLDER || 'aparkfinder/parking',
      public_id: originalName ? originalName.replace(/\.[^/.]+$/, '') + '-' + Date.now() : undefined,
      overwrite: false,
      resource_type: 'image',
      transformation: [{ quality: 'auto' }, { fetch_format: 'auto' }],
    };

    cloudinary.uploader.upload(filePath, opts, (error, result) => {
      if (error) return reject(error);
      resolve(result);
    });
  });
}

// Register Parking Space
export const registerParkingSpace = async (req, res) => {
  if (!req.user) {
    return res.status(401).json({ message: 'User not authenticated' });
  }

  try {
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
      pinkParking, //user side , parking search suggestion for women (filter type), seller side my spaces also add
      parkingType,  // "government" | "private" - default: private
      discount,
      registrationType,
      startDateTime,
      endDateTime,
      pricing,
      lateFeePerHour
    } = req.body;


    console.log("data : ", req.body)

    let pricingParsed = pricing;

    let vehicleSpots = req.body.vehicleSpots;

    if (typeof vehicleSpots === "string") {
      try {
        vehicleSpots = JSON.parse(vehicleSpots);
      } catch (err) {
        return res.status(400).json({
          message: "Invalid vehicleSpots format"
        });
      }
    }

    if (typeof pricing === "string") {
      try {
        pricingParsed = JSON.parse(pricing);
      } catch (err) {
        return res.status(400).json({ message: '"pricing" is not valid JSON' });
      }
    }

    if (pricingParsed?.hourly) {
      const vehicles = ["twoWheeler", "fourWheeler", "heavyWheeler"];

      for (const v of vehicles) {
        const slabs = pricingParsed?.hourly?.[v]?.slabs;

        if (slabs && slabs.length > 0) {
          // ✅ sort slabs (important)
          slabs.sort((a, b) => a.fromHour - b.fromHour);

          // ✅ first slab must be fixed
          if (slabs[0].type !== "fixed" || slabs[0].fromHour !== 0) {
            return res.status(400).json({
              message: `${v} first slab must start from 0 and be fixed`
            });
          }
        }
      }
    }


    // Parse address
    let addressParsed = address;
    if (typeof address === 'string') {
      try {
        addressParsed = JSON.parse(address);
      } catch (err) {
        return res.status(400).json({ message: '"address" is not valid JSON' });
      }
    }

    // Parse availability
    let availabilityParsed = availability;
    if (typeof availability === 'string') {
      try {
        availabilityParsed = JSON.parse(availability);
      } catch (err) {
        return res.status(400).json({ message: '"availability" is not valid JSON' });
      }
    }

    // Parse location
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

    if ((!coords || coords.some(Number.isNaN)) && req.body.lat !== undefined && req.body.lng !== undefined) {
      coords = [Number(req.body.lng), Number(req.body.lat)];
    }

    if (!coords || coords.length !== 2) {
      return res.status(400).json({ message: 'Invalid location coordinates' });
    }

    const [lonNum, latNum] = coords.map(v => Number(v));
    const valid =
      Number.isFinite(lonNum) && Number.isFinite(latNum) &&
      lonNum >= -180 && lonNum <= 180 &&
      latNum >= -90 && latNum <= 90;
    if (!valid) {
      return res.status(400).json({ message: 'Invalid location coordinates' });
    }

    // Process photos
    const photos = [];
    if (req.files && req.files.length > 0) {
      for (const file of req.files) {
        if (file.buffer) {
          try {
            const result = await uploadBufferToCloudinary(file.buffer, file.originalname, process.env.CLOUDINARY_UPLOAD_FOLDER);
            if (result?.secure_url) {
              photos.push(result.secure_url);
              continue;
            } else if (result?.url) {
              photos.push(result.url);
              continue;
            }
          } catch (err) {
            console.error('Cloudinary upload failed for', file.originalname, err);
          }
        }

        if (file.path) {
          try {
            const result = await uploadFilePathToCloudinary(file.path, file.originalname, process.env.CLOUDINARY_UPLOAD_FOLDER);
            if (result?.secure_url) {
              photos.push(result.secure_url);
              try { fs.unlinkSync(file.path); } catch { }
              continue;
            } else if (result?.url) {
              photos.push(result.url);
              try { fs.unlinkSync(file.path); } catch { }
              continue;
            }
          } catch (err) {
            console.error('Cloudinary upload from path failed:', err);
          }
        }

        const url = makePhotoUrlFromFile(req, file);
        if (url) photos.push(url);
        else if (file.filename) photos.push(`/uploads/${file.filename}`);
        else if (file.path) photos.push(file.path);
      }
    }

    // Parse amenities
    let amenitiesParsed = amenities;
    if (typeof amenities === 'string') {
      if (amenities.trim().startsWith('[')) {
        try { amenitiesParsed = JSON.parse(amenities); } catch { amenitiesParsed = []; }
      } else {
        amenitiesParsed = amenities.split(',').map(s => s.trim()).filter(Boolean);
      }
    }
    if (!Array.isArray(amenitiesParsed)) amenitiesParsed = [];

    // Parse discount
    let discountNum = 0;
    if (discount !== undefined && discount !== null) {
      discountNum = Number(discount);
      if (Number.isNaN(discountNum)) discountNum = 0;
      discountNum = Math.max(0, Math.min(100, discountNum));
    }


    // for handle duration type parking

    if (registrationType === "duration") {
      if (!startDateTime || !endDateTime) {
        return res.status(400).json({
          success: false,
          message: "Start DateTime and End DateTime are required"
        });
      }

      if (new Date(endDateTime) <= new Date(startDateTime)) {
        return res.status(400).json({
          success: false,
          message: "End DateTime must be greater than Start DateTime"
        });
      }
    }

    // ✅ safe parse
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

    const pricingOverridesParsed = parseJSONField(req.body.pricingOverrides);
    const slotOverridesParsed = parseJSONField(req.body.slotOverrides);

    // ✅ validation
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

    try {
      validateOverrides(pricingOverridesParsed, slotOverridesParsed);
    } catch (err) {
      return res.status(400).json({ message: err.message });
    }

    // ✅ normalize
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
      owner: req.user._id,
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
      photos,
      discount: discountNum,
      pricing: pricingParsed || {},
      pricingOverrides: normalizedPricingOverrides,
      slotOverrides: normalizedSlotOverrides,
      registrationType: registrationType,
      startDateTime: registrationType === "duration" ? startDateTime : null,
      endDateTime: registrationType === "duration" ? endDateTime : null,
      lateFeePerHour: Number(lateFeePerHour) || 0,
      pinkParking: pinkParking === true || pinkParking === 'true' || pinkParking === 1,
      parkingType: ['government', 'private'].includes(parkingType) ? parkingType : 'private'
    });

    await parkingSpace.save();

    const parkingObj = parkingSpace.toObject();
    if (Array.isArray(parkingObj.photos)) {
      parkingObj.photos = parkingObj.photos.map(p =>
        p?.startsWith('http') ? p : p?.startsWith('/') ? `${req.protocol}://${req.get('host')}${p}` : `${req.protocol}://${req.get('host')}/uploads/${p}`
      );
    }

    res.status(201).json({ message: 'Parking space registered successfully!', data: parkingObj });
  } catch (error) {
    console.error('Error registering parking space:', error.message);
    res.status(500).json({ message: 'Failed to register parking space', error: error.message });
  }
};

// Get Availability
export const getParkingSpaceAvailability = async (req, res) => {
  const { id: spaceId } = req.params;

  if (!req.user) return res.status(401).json({ message: 'User not authenticated' });

  try {
    const parkingSpace = await ParkingSpace.findById(spaceId);
    if (!parkingSpace || parkingSpace.isDeleted) {
      return res.status(404).json({ message: 'Parking space not found' });
    }

    const availability = (parkingSpace.availability || [])
      .flatMap(avail => (avail.slots || []).map(slot => ({
        startTime: slot.startTime?.toISOString() || null,
        endTime: slot.endTime?.toISOString() || null,
        isBooked: !!slot.isBooked,
      })));

    res.status(200).json({ availability });
  } catch (error) {
    console.error('Error fetching availability:', error.message);
    res.status(500).json({ message: 'Failed to fetch availability', error: error.message });
  }
};

//  update parking space along with duration
export const updateParkingSpace = async (req, res) => {
  try {
    const parkingSpace = await ParkingSpace.findById(req.params.id);

    if (!parkingSpace) {
      return res.status(404).json({ message: 'Parking space not found' });
    }

    if (parkingSpace.owner.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'Not authorized' });
    }

    // ===============================
    // ✅ NEW: HANDLE DURATION UPDATE
    // ===============================
    const newRegistrationType = req.body.registrationType || parkingSpace.registrationType;

    if (req.body.pricing) {
      if (typeof req.body.pricing === "string") {
        try {
          req.body.pricing = JSON.parse(req.body.pricing);
        } catch {
          return res.status(400).json({ message: "Invalid pricing JSON" });
        }
      }
    }

    if (newRegistrationType === "duration") {
      const start = req.body.startDateTime || parkingSpace.startDateTime;
      const end = req.body.endDateTime || parkingSpace.endDateTime;

      if (!start || !end) {
        return res.status(400).json({
          message: "Start DateTime and End DateTime are required for duration parking"
        });
      }

      if (new Date(end) <= new Date(start)) {
        return res.status(400).json({
          message: "End DateTime must be greater than Start DateTime"
        });
      }

      // ✅ If extended, reactivate parking
      if (new Date(end) > new Date()) {
        req.body.isExpired = false;
        req.body.isOnline = true;
      }
    }

    // ===============================
    // ✅ NEW: HANDLE TYPE SWITCH
    // ===============================
    if (req.body.registrationType === "permanent") {
      req.body.startDateTime = null;
      req.body.endDateTime = null;
      req.body.isExpired = false;
    }

    // ===============================
    // EXISTING PHOTO LOGIC (UNCHANGED)
    // ===============================
    if (req.files && req.files.length > 0) {
      const newPhotos = [];

      for (const file of req.files) {
        if (file.buffer) {
          try {
            const result = await uploadBufferToCloudinary(file.buffer, file.originalname);
            if (result?.secure_url) newPhotos.push(result.secure_url);
            else if (result?.url) newPhotos.push(result.url);
          } catch (err) {
            console.error('Upload failed:', err);
          }
        }

        if (file.path) {
          try {
            const result = await uploadFilePathToCloudinary(file.path, file.originalname);
            if (result?.secure_url) {
              newPhotos.push(result.secure_url);
              try { fs.unlinkSync(file.path); } catch { }
            } else if (result?.url) {
              newPhotos.push(result.url);
              try { fs.unlinkSync(file.path); } catch { }
            }
          } catch (err) {
            console.error('Path upload failed:', err);
          }
        }

        const url = makePhotoUrlFromFile(req, file);
        if (url) newPhotos.push(url);
        else if (file.filename) newPhotos.push(`/uploads/${file.filename}`);
      }

      const existing = Array.isArray(parkingSpace.photos) ? parkingSpace.photos : [];
      req.body.photos = [...existing, ...newPhotos];
    }



    // ===============================
    // ✅ NEW: HANDLE SLOT OVERRIDES
    // ===============================
    if (req.body.slotOverrides) {
      if (!Array.isArray(req.body.slotOverrides)) {
        return res.status(400).json({
          message: "slotOverrides must be an array"
        });
      }

      req.body.slotOverrides = req.body.slotOverrides.map((s) => {
        const start = new Date(s.startDateTime);
        const end = new Date(s.endDateTime);

        if (!start || !end || isNaN(start) || isNaN(end)) {
          throw new Error("Invalid slotOverrides date format");
        }

        if (end <= start) {
          throw new Error("slotOverrides endDateTime must be greater than startDateTime");
        }

        return {
          startDateTime: start,
          endDateTime: end,
          totalSpots: Number(s.totalSpots)
        };
      });
    }


    const vehicleTypes = ["twoWheeler", "fourWheeler", "heavyWheeler"];

    let bookedMap = {};

    for (const type of vehicleTypes) {
      bookedMap[type] = await Booking.countDocuments({
        parkingSpace: parkingSpace._id,
        vehicleType: type,
        paymentStatus: "paid",
        status: { $in: ['pending', 'accepted', 'confirmed', 'active', 'overdue'] }
      });
    }

    if (req.body.vehicleSpots) {
      const newVehicleSpots = req.body.vehicleSpots;

      let updatedAvailable = {};

      for (const type of vehicleTypes) {
        const total = newVehicleSpots[type] || 0;
        const booked = bookedMap[type] || 0;

        updatedAvailable[type] = Math.max(0, total - booked);
      }

      req.body.availableVehicleSpots = updatedAvailable;
    }

    // ===============================
    // UPDATE DB (UNCHANGED)
    // ===============================
    const updatedSpace = await ParkingSpace.findByIdAndUpdate(
      req.params.id,
      { $set: req.body },
      { new: true }
    );

    // ===============================
    // RESPONSE FORMAT (UNCHANGED)
    // ===============================
    const updatedObj = updatedSpace.toObject();

    if (Array.isArray(updatedObj.photos)) {
      updatedObj.photos = updatedObj.photos.map(p =>
        p?.startsWith('http')
          ? p
          : p?.startsWith('/')
            ? `${req.protocol}://${req.get('host')}${p}`
            : `${req.protocol}://${req.get('host')}/uploads/${p}`
      );
    }

    res.json(updatedObj);

  } catch (error) {
    console.error(error);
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
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: 'Invalid parking space id' });
    }

    const parkingSpace = await ParkingSpace.findById(id);
    if (!parkingSpace || parkingSpace.isDeleted) {
      return res.status(404).json({ message: 'Parking space not found' });
    }

    if (parkingSpace.owner.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'Not authorized' });
    }

    parkingSpace.isOnline = isOnline;
    await parkingSpace.save();

    const psObj = parkingSpace.toObject();
    if (Array.isArray(psObj.photos)) {
      psObj.photos = psObj.photos.map(p =>
        p?.startsWith('http') ? p : p?.startsWith('/') ? `${req.protocol}://${req.get('host')}${p}` : `${req.protocol}://${req.get('host')}/uploads/${p}`
      );
    }

    return res.json({ message: 'Status updated', parkingSpace: psObj });
  } catch (error) {
    console.error('Error setting online status', error);
    return res.status(500).json({ message: 'Failed to set online status' });
  }
};

// Delete Parking Space (Soft Delete)
export const deleteParkingSpace = async (req, res) => {
  try {
    const parkingSpace = await ParkingSpace.findById(req.params.id);
    if (!parkingSpace) return res.status(404).json({ message: 'Parking space not found' });
    if (parkingSpace.owner.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'Not authorized' });
    }

    parkingSpace.isDeleted = true;
    parkingSpace.deletedAt = new Date();
    await parkingSpace.save();

    res.json({ message: 'Parking space removed' });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Failed to delete parking space' });
  }
};

// Get All Parking Spaces (with optional geo + time filter)
export const getParkingSpaces = async (req, res) => {
  try {
    const { lat, lng, radius, startTime, endTime, onlyAvailable, rating, amenities, minPrice, maxPrice, minDiscount, hasOffer, pinkParkingOnly, parkingType } = req.query;
    let vehicleType = req.query.vehicleType;
    const query = { isDeleted: { $ne: true }, isOnline: true };

    //     if (rating) {
    //   query.rating = { $gte: Number(rating) };
    // }

    if (amenities) {
      const amenitiesArray = amenities.split(',').map(a => a.trim().toLowerCase());
      query.amenities = { $in: amenitiesArray };
    }

    // if (minPrice || maxPrice) {
    //   query.pricePerHour = {};

    //   if (minPrice) query.pricePerHour.$gte = Number(minPrice);
    //   if (maxPrice) query.pricePerHour.$lte = Number(maxPrice);
    // }

    if (minDiscount) {
      query.discount = { $gte: Number(minDiscount) };
    }
    // 🎯 Offer Filter (ANY discount > 0)
    if (hasOffer === "true") {
      query.discount = { $gt: 0 };
    }

    // Pink Parking filter
    // pinkParkingOnly=true -> show only pink spaces
    // female user -> show all (pink + normal)
    // male/unknown -> hide pink spaces
    if (pinkParkingOnly === 'true') {
      query.pinkParking = true;
    }

    // Parking Type filter: parkingType=government | parkingType=private
    if (parkingType && ['government', 'private'].includes(parkingType)) {
      query.parkingType = parkingType;
    }
    // } else {
    //   const userGender = req.user?.profile?.gender || req.user?.gender;
    //   if (userGender !== 'female') {
    //     query.pinkParking = { $ne: true };
    //   }
    // }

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
        return res.status(400).json({ message: 'Invalid startTime or endTime' });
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

        let totalSpots = Number(p.totalSpots ?? p.total_spots ?? p.slots ?? p.capacity ?? 0) || 0;

        // ✅ APPLY SLOT OVERRIDE (CORE FIX)
        const checkDate = parsedStart || new Date();

        // ✅ apply dynamic pricing
        const appliedPricing = getApplicablePricing(p, checkDate);

        const appliedSpots = getApplicableSpots(p, checkDate);

        // ✅ DO NOT overwrite original
        out.pricing = appliedPricing;

        // keep original total
        out.totalSpots = p.totalSpots;

        // new field for override
        out.dynamicTotalSpots = appliedSpots;

        if (parsedStart && parsedEnd) {

          const overlappingStatuses = ['pending', 'accepted', 'confirmed', 'active', 'overdue'];

          const overlappingCount = await Booking.countDocuments({
            parkingSpace: p._id,
            $or: [
              {
                status: 'overdue'
              },
              {
                bookingType: 'walkin',
                paymentMode: 'pay_out',
                status: 'active'
              },
              {
                paymentStatus: "paid",
                status: { $in: overlappingStatuses },
                startTime: { $lt: parsedEnd },
                sessionEndAt: { $gt: parsedStart }
              }
            ]
          });

          const vehicleTypes = ["twoWheeler", "fourWheeler", "heavyWheeler"];
          out.vehicleAvailability = {};
          out.availableVehicleSpots = out.vehicleAvailability;

          for (const type of vehicleTypes) {
            const total = p.vehicleSpots?.[type] || 0;
            if (!total) {
              out.vehicleAvailability[type] = 0;
              continue;
            }

            const booked = await Booking.countDocuments({
              parkingSpace: p._id,
              vehicleType: type,
              $or: [
                { status: 'overdue' },
                {
                  bookingType: 'walkin',
                  paymentMode: 'pay_out',
                  status: 'active',
                },
                {
                  paymentStatus: "paid",
                  status: { $in: ['pending', 'accepted', 'confirmed', 'active', 'overdue'] },
                  startTime: { $lt: parsedEnd },
                  sessionEndAt: { $gt: parsedStart },
                },
              ]
            });

            const reservedForType = getReservedSlots(p, total, config);
            out.vehicleAvailability[type] = Math.max(0, total - booked - reservedForType);
          }

          // ✅ vehicle-wise logic (if exists)
          if (
            !vehicleType ||
            vehicleType === "undefined" ||
            vehicleType === "null" ||
            vehicleType === ""
          ) {
            vehicleType = null;
          }

          const allowedTypes = ["twoWheeler", "fourWheeler", "heavyWheeler"];

          if (vehicleType && !allowedTypes.includes(vehicleType)) {
            vehicleType = null;
          }

          // ✅ vehicle-wise logic (if exists)
          if (p.vehicleSpots && Object.keys(p.vehicleSpots).length > 0) {

            // 👉 CASE 1: vehicleType PROVIDED
            if (vehicleType && p.vehicleSpots && p.vehicleSpots[vehicleType]) {
              const baseVehicleSpots = p.vehicleSpots[vehicleType];

              const bookedCount = await Booking.countDocuments({
                parkingSpace: p._id,
                vehicleType: vehicleType,
                $or: [
                  { status: 'overdue' },
                  {
                    bookingType: 'walkin',
                    paymentMode: 'pay_out',
                    status: 'active',
                  },
                  {
                    status: { $in: ['pending', 'accepted', 'confirmed', 'active', 'overdue'] },
                    paymentStatus: "paid",
                    startTime: { $lt: parsedEnd },
                    sessionEndAt: { $gt: parsedStart },
                  },
                ]
              });

              const reservedForType = getReservedSlots(p, baseVehicleSpots, config);
              out.availableSpots = Math.max(0, baseVehicleSpots - bookedCount - reservedForType);

              out.selectedVehicleType = vehicleType;
              out.totalVehicleSpots = baseVehicleSpots;
            }
            // 👉 CASE 2: NO vehicleType → RETURN TOTAL
            else {
              const reservedForTotal = getReservedSlots(p, appliedSpots, config);
              out.availableSpots = Math.max(0, appliedSpots - overlappingCount - reservedForTotal);

              out.selectedVehicleType = null;
              out.totalVehicleSpots = null;
            }

          } else {
            // ✅ fallback old system
            const reservedForTotal = getReservedSlots(p, appliedSpots, config);
            out.availableSpots = Math.max(0, appliedSpots - overlappingCount - reservedForTotal);
          }

        } else {
          out.availableSpots = await getActiveSlotAvailability(p, null, totalSpots, config);

          // ✅ Dynamically populate vehicle-wise availability when parsedStart and parsedEnd are not provided
          const vehicleTypes = ["twoWheeler", "fourWheeler", "heavyWheeler"];
          out.vehicleAvailability = {};
          out.availableVehicleSpots = out.vehicleAvailability;
          for (const type of vehicleTypes) {
            const total = p.vehicleSpots?.[type] || 0;
            if (!total) {
              out.vehicleAvailability[type] = 0;
              continue;
            }
            out.vehicleAvailability[type] = await getActiveSlotAvailability(p, type, total, config);
          }
        }
        if (Array.isArray(out.photos)) {
          out.photos = out.photos.map(ph =>
            typeof ph === 'string'
              ? ph.startsWith('http') ? ph : ph.startsWith('/') ? `${req.protocol}://${req.get('host')}${ph}` : `${req.protocol}://${req.get('host')}/uploads/${ph}`
              : ph
          );
        }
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
    res.json(filtered);
  } catch (err) {
    console.error('[getParkingSpaces] error:', err);
    res.status(500).json({ message: 'Failed to fetch parking spaces', error: err.message });
  }
};


// Get Single Parking Space
export const getParkingSpaceById = async (req, res) => {
  try {
    const parkingSpace = await ParkingSpace.findById(req.params.id).populate('owner', 'name');
    if (!parkingSpace || parkingSpace.isDeleted) {
      return res.status(404).json({ message: 'Parking space not found' });
    }

    const obj = parkingSpace.toObject();
    if (Array.isArray(obj.photos)) {
      // ✅ Handle expiry
      const now = new Date();

      if (obj.registrationType === 'duration' && obj.endDateTime && new Date(obj.endDateTime) < now) {
        await ParkingSpace.findByIdAndUpdate(obj._id, {
          isOnline: false,
          isExpired: true
        });

        obj.isOnline = false;
        obj.isExpired = true;
      }

      // ✅ Fix photos mapping
      if (Array.isArray(obj.photos)) {
        obj.photos = obj.photos.map(p =>
          p?.startsWith('http')
            ? p
            : p?.startsWith('/')
              ? `${req.protocol}://${req.get('host')}${p}`
              : `${req.protocol}://${req.get('host')}/uploads/${p}`
        );
      }
    }

    // ✅ Dynamically calculate available spots and available vehicle spots (excluding reserved percentage)
    const config = await SystemConfig.findOne();
    const totalSpots = Number(parkingSpace.totalSpots ?? 1);
    obj.availableSpots = await getActiveSlotAvailability(parkingSpace, null, totalSpots, config);

    const vehicleTypes = ["twoWheeler", "fourWheeler", "heavyWheeler"];
    obj.availableVehicleSpots = {};
    for (const type of vehicleTypes) {
      const total = parkingSpace.vehicleSpots?.[type] || 0;
      if (!total) {
        obj.availableVehicleSpots[type] = 0;
        continue;
      }
      obj.availableVehicleSpots[type] = await getActiveSlotAvailability(parkingSpace, type, total, config);
    }

    res.json(obj);
  } catch (error) {
    res.status(500).json({ message: 'Failed to get parking space', error: error.message });
  }
};


// export const getMyParkingSpaces = async (req, res) => {
//   try {
//     const { startTime, endTime, startDate, endDate } = req.query;



//     const parkingSpaces = await ParkingSpace.find({
//       owner: req.user._id,
//       isDeleted: { $ne: true }
//     }).sort('-createdAt');

//     let parsedStart = null;
//     let parsedEnd = null;

//     // Case 1: Full datetime (startTime + endTime)
//     if (startTime && endTime) {
//       parsedStart = new Date(startTime);
//       parsedEnd = new Date(endTime);

//       if (isNaN(parsedStart) || isNaN(parsedEnd) || parsedEnd <= parsedStart) {
//         return res.status(400).json({ message: 'Invalid startTime or endTime' });
//       }
//     }

//     // Case 2: Only date range (startDate + endDate)
//     else if (startDate && endDate) {
//       parsedStart = new Date(startDate);
//       parsedStart.setHours(0, 0, 0, 0);

//       parsedEnd = new Date(endDate);
//       parsedEnd.setHours(23, 59, 59, 999);

//       if (isNaN(parsedStart) || isNaN(parsedEnd) || parsedEnd <= parsedStart) {
//         return res.status(400).json({ message: 'Invalid startDate or endDate' });
//       }
//     }

// let normalized = await Promise.all(
//   parkingSpaces.map(async (ps) => {
//     const obj = ps.toObject();

//     const totalSpots = Number(ps.totalSpots || 0);

//     if (parsedStart && parsedEnd) {
//       // const bookedCount = await BookedSlot.countDocuments({
//       //   parkingSpace: ps._id,
//       //   startTime: { $lt: parsedEnd },
//       //   endTime: { $gt: parsedStart },
//       //   status: { $in: ["accepted", "confirmed", "active"] }
//       // });

//       const bookedCount = await Booking.countDocuments({
//   parkingSpace: ps._id,
//   startTime: { $lt: parsedEnd },
//   endTime: { $gt: parsedStart },
//   status: { $in: ["accepted", "confirmed", "active", "overdue"] },
//   paymentStatus: "paid",
// });

//       obj.availableSpots = Math.max(0, totalSpots - bookedCount);
//     } else {
//       obj.availableSpots = Number(ps.availableSpots ?? totalSpots);
//     }

//     if (Array.isArray(obj.photos)) {
// // ✅ Handle expiry
// const now = new Date();

// if (obj.registrationType === 'duration' && obj.endDateTime && new Date(obj.endDateTime) < now) {
//   await ParkingSpace.findByIdAndUpdate(obj._id, {
//     isOnline: false,
//     isExpired: true
//   });

//   obj.isOnline = false;
//   obj.isExpired = true;
// }

// // ✅ Fix photos mapping
// if (Array.isArray(obj.photos)) {
//   obj.photos = obj.photos.map(p =>
//     p?.startsWith('http')
//       ? p
//       : p?.startsWith('/')
//       ? `${req.protocol}://${req.get('host')}${p}`
//       : `${req.protocol}://${req.get('host')}/uploads/${p}`
//   );
// }
//     }

//     return obj;
//   })
// );

// // ✅ IMPORTANT: filter INSIDE normalized (same variable)
// if (parsedStart && parsedEnd) {
//   normalized = normalized.filter(space => space.availableSpots > 0);
// }

//     res.json(normalized);

//   } catch (error) {
//     console.error(error);
//     res.status(500).json({ message: 'Failed to get your parking spaces' });
//   }
// };


export const getMyParkingSpaces = async (req, res) => {
  try {
    const { startTime, endTime, startDate, endDate, vehicleType } = req.query;

    const parkingSpaces = await ParkingSpace.find({
      owner: req.user._id,
      isDeleted: { $ne: true }
    }).sort('-createdAt');

    let parsedStart = null;
    let parsedEnd = null;

    // ✅ Case 1: datetime
    if (startTime && endTime) {
      parsedStart = new Date(startTime);
      parsedEnd = new Date(endTime);

      if (isNaN(parsedStart) || isNaN(parsedEnd) || parsedEnd <= parsedStart) {
        return res.status(400).json({ message: 'Invalid startTime or endTime' });
      }
    }

    // ✅ Case 2: date range
    else if (startDate && endDate) {
      parsedStart = new Date(startDate);
      parsedStart.setHours(0, 0, 0, 0);

      parsedEnd = new Date(endDate);
      parsedEnd.setHours(23, 59, 59, 999);

      if (isNaN(parsedStart) || isNaN(parsedEnd) || parsedEnd <= parsedStart) {
        return res.status(400).json({ message: 'Invalid startDate or endDate' });
      }
    }

    let normalized = await Promise.all(
      parkingSpaces.map(async (ps) => {
        const obj = ps.toObject();

        // ✅ Apply slot override (same as public API)
        const checkDate = parsedStart || new Date();
        const appliedSpots = getApplicableSpots(ps, checkDate);

        // ✅ Decide total spots (vehicle-wise or fallback)
        // let totalSpots;

        // if (ps.vehicleSpots && ps.vehicleSpots[vehicleType]) {
        //   totalSpots = ps.vehicleSpots[vehicleType];
        // } else {
        //   totalSpots = appliedSpots || Number(ps.totalSpots || 0);
        // }

        let totalSpots;

        if (vehicleType && ps.vehicleSpots && ps.vehicleSpots[vehicleType]) {
          // 👉 vehicle specific
          totalSpots = ps.vehicleSpots[vehicleType];
        } else {
          // 👉 total (NO vehicleType)
          totalSpots = appliedSpots || Number(ps.totalSpots || 0);
        }

        if (parsedStart && parsedEnd) {

          const bookedCount = await Booking.countDocuments({
            parkingSpace: ps._id,
            vehicleType: vehicleType, // ✅ vehicle-based filtering
            $or: [
              {
                status: 'overdue'
              },
              {
                bookingType: 'walkin',
                paymentMode: 'pay_out',
                status: 'active'
              },
              {
                status: { $in: ["accepted", "confirmed", "active", "overdue", "pending"] },
                paymentStatus: "paid",
                startTime: { $lt: parsedEnd },
                sessionEndAt: { $gt: parsedStart }
              },
            ]
          });

          obj.availableSpots = Math.max(0, totalSpots - bookedCount);

        } else {
          // ✅ fallback old logic
          obj.availableSpots = await getActiveSlotAvailability(ps, vehicleType || null, totalSpots);
        }

        // ✅ extra info for frontend
        obj.selectedVehicleType = vehicleType;
        obj.totalVehicleSpots = totalSpots;
        obj.vehicleSpots = ps.vehicleSpots || null;

        // ✅ expiry handling (unchanged)
        const now = new Date();

        if (obj.registrationType === 'duration' && obj.endDateTime && new Date(obj.endDateTime) < now) {
          await ParkingSpace.findByIdAndUpdate(obj._id, {
            isOnline: false,
            isExpired: true
          });

          obj.isOnline = false;
          obj.isExpired = true;
        }

        // ✅ photo fix (unchanged)
        if (Array.isArray(obj.photos)) {
          obj.photos = obj.photos.map(p =>
            p?.startsWith('http')
              ? p
              : p?.startsWith('/')
                ? `${req.protocol}://${req.get('host')}${p}`
                : `${req.protocol}://${req.get('host')}/uploads/${p}`
          );
        }

        return obj;
      })
    );

    // ✅ filter available only
    if (parsedStart && parsedEnd) {
      normalized = normalized.filter(space => space.availableSpots > 0);
    }

    res.json(normalized);

  } catch (error) {
    console.error(error);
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
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: 'Invalid parking space id' });
    }

    const parkingSpace = await ParkingSpace.findById(id);
    if (!parkingSpace || parkingSpace.isDeleted) {
      return res.status(404).json({ message: 'Parking space not found' });
    }

    if (parkingSpace.owner.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'Not authorized' });
    }

    // Check if the new totalSpots is less than the number of currently booked slots
    const bookedCount = await BookedSlot.countDocuments({
      parkingSpace: id,
      isCancelled: { $ne: true },
      endTime: { $gt: new Date() } // Only consider future bookings
    });

    if (totalSpots < bookedCount) {
      return res.status(400).json({
        message: `Cannot reduce total slots to ${totalSpots}. There are currently ${bookedCount} future bookings.`
      });
    }

    // Update totalSpots and availableSpots
    parkingSpace.totalSpots = totalSpots;
    // Recalculate availableSpots based on the new total and current bookings
    parkingSpace.availableSpots = Math.max(0, totalSpots - bookedCount);

    await parkingSpace.save();

    const psObj = parkingSpace.toObject();
    // Re-apply photo URL normalization for response consistency
    if (Array.isArray(psObj.photos)) {
      psObj.photos = psObj.photos.map(p =>
        p?.startsWith('http') ? p : p?.startsWith('/') ? `${req.protocol}://${req.get('host')}${p}` : `${req.protocol}://${req.get('host')}/uploads/${p}`
      );
    }

    return res.json({ message: 'Parking slots updated successfully', parkingSpace: psObj });
  } catch (error) {
    console.error('Error updating parking slots', error);
    return res.status(500).json({ message: 'Failed to update parking slots' });
  }
};