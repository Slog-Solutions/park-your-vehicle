import mongoose from 'mongoose';
import dotenv from 'dotenv';
import { logger } from '../utils/logger.js';
dotenv.config();

mongoose.connect(process.env.MONGODB_URI)
  .then(() => logger.info('Connected to MongoDB'))
  .catch(err => { logger.error('DB error:', err); process.exit(1); });

const NEW_SLABS = [
  { fromHour: 0, toHour: 2, price: 30, type: 'fixed' },
  { fromHour: 2, toHour: 5, price: 10, type: 'increment' },
  { fromHour: 5, toHour: 12, price: 8, type: 'increment' },
];

const VEHICLE_TYPES = ['twoWheeler', 'fourWheeler', 'heavyWheeler'];

const update = async () => {
  const ParkingSpace = (await import('../models/ParkingSpace.js')).default;
  const spaces = await ParkingSpace.find({});

  let updated = 0;
  for (const space of spaces) {
    let changed = false;
    const pricing = space.pricing || {};
    const hourly = pricing.hourly || {};

    for (const vt of VEHICLE_TYPES) {
      const slabs = hourly[vt]?.slabs;
      
      if (slabs && slabs.length === 3) {
        // Check if it matches the old defaults I injected: 0-3, 3-12, 12-24
        if (
          slabs[0].fromHour === 0 && slabs[0].toHour === 3 &&
          slabs[1].fromHour === 3 && slabs[1].toHour === 12 &&
          slabs[2].fromHour === 12 && slabs[2].toHour === 24
        ) {
          // Update to new slabs
          pricing.hourly[vt].slabs = NEW_SLABS.map(s => ({ ...s }));
          changed = true;
        }
      }
    }

    if (changed) {
      space.pricing = pricing;
      space.markModified('pricing');
      await space.save();
      logger.info(`Updated slabs for: "${space.title}" (${space._id})`);
      updated++;
    }
  }

  logger.info(`\nDone — updated ${updated} parking(s)`);
  await mongoose.connection.close();
  process.exit(0);
};

update().catch(err => { logger.error(err); process.exit(1); });
