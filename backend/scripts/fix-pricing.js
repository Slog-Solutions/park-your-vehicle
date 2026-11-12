import mongoose from 'mongoose';
import dotenv from 'dotenv';
import { logger } from '../utils/logger.js';
dotenv.config();

mongoose.connect(process.env.MONGODB_URI)
  .then(() => logger.info('Connected to MongoDB'))
  .catch(err => { logger.error('DB error:', err); process.exit(1); });

// Fix ALL parkings that have empty hourly slabs or missing day pricing for any vehicle type.
// Strategy: if twoWheeler pricing exists, copy it to other types that are missing.
// If ALL are missing, set a sensible default.

const DEFAULT_HOURLY_SLABS = [
  { fromHour: 0, toHour: 3,  price: 30,  type: 'fixed' },   // first 3 hrs flat ₹30
  { fromHour: 3, toHour: 12, price: 10,  type: 'increment' }, // ₹10/hr after
  { fromHour: 12, toHour: 24, price: 8,  type: 'increment' }, // ₹8/hr after 12hrs
];

const VEHICLE_TYPES = ['twoWheeler', 'fourWheeler', 'heavyWheeler'];

const fix = async () => {
  const ParkingSpace = (await import('../models/ParkingSpace.js')).default;
  const spaces = await ParkingSpace.find({});

  let fixed = 0;
  for (const space of spaces) {
    let changed = false;
    const pricing = space.pricing || {};

    // --- FIX HOURLY SLABS ---
    const hourly = pricing.hourly || {};

    // Find a donor type that has slabs configured
    let donorSlabs = null;
    for (const vt of VEHICLE_TYPES) {
      const slabs = hourly[vt]?.slabs;
      if (slabs && slabs.length > 0) { donorSlabs = slabs; break; }
    }

    // If no donor found at all, use defaults
    if (!donorSlabs) donorSlabs = DEFAULT_HOURLY_SLABS;

    for (const vt of VEHICLE_TYPES) {
      const slabs = hourly[vt]?.slabs;
      if (!slabs || slabs.length === 0) {
        if (!pricing.hourly) pricing.hourly = {};
        if (!pricing.hourly[vt]) pricing.hourly[vt] = {};
        pricing.hourly[vt].slabs = donorSlabs.map(s => ({ ...s })); // clone
        changed = true;
      }
    }

    // --- FIX DAY PRICING ---
    const day = pricing.day || {};
    const donorDay = day.twoWheeler || day.fourWheeler || day.heavyWheeler || 0;

    for (const vt of VEHICLE_TYPES) {
      if (!day[vt]) {
        if (!pricing.day) pricing.day = {};
        pricing.day[vt] = donorDay || 0;
        changed = true;
      }
    }

    if (changed) {
      space.pricing = pricing;
      space.markModified('pricing');
      await space.save();
      logger.info(`Fixed pricing for: "${space.title}" (${space._id})`);
      fixed++;
    }
  }

  logger.info(`\nDone — fixed ${fixed} parking(s)`);
  await mongoose.connection.close();
  process.exit(0);
};

fix().catch(err => { logger.error(err); process.exit(1); });
