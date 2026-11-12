import connectDB from '../config/db.js';
import ParkingSpace from '../models/ParkingSpace.js';
import { logger } from '../utils/logger.js';

async function run() {
  await connectDB();
  const spaces = await ParkingSpace.find({
    $or: [
      { 'pricingOverrides.0': { $exists: true } },
      { 'title': 'S2-Sumit' }
    ]
  });

  logger.info(`Found ${spaces.length} spaces to check/migrate.`);

  for (const space of spaces) {
    let modified = false;
    if (Array.isArray(space.pricingOverrides)) {
      for (const override of space.pricingOverrides) {
        if (override.pricing && override.pricing.hourly) {
          for (const vt of ['twoWheeler', 'fourWheeler', 'heavyWheeler']) {
            const vtPricing = override.pricing.hourly[vt];
            if (vtPricing) {
              const rate = typeof vtPricing.rate === 'number'
                ? vtPricing.rate
                : (Array.isArray(vtPricing.slabs) && vtPricing.slabs[0]?.price) || 0;
              
              if (!Array.isArray(vtPricing.slabs) || vtPricing.slabs.length === 0) {
                vtPricing.slabs = [
                  { fromHour: 0, toHour: 24, price: rate, type: 'increment' }
                ];
                vtPricing.rate = rate;
                modified = true;
              }
            }
          }
        }

        if (override.pricing && override.pricing.day) {
          const flatRate = override.pricing.day.rate;
          for (const vt of ['twoWheeler', 'fourWheeler', 'heavyWheeler']) {
            if (typeof override.pricing.day[vt] !== 'number' && typeof flatRate === 'number') {
              override.pricing.day[vt] = flatRate;
              modified = true;
            }
          }
        }
      }
    }

    if (modified) {
      space.markModified('pricingOverrides');
      await space.save();
      logger.info(`✅ Fixed pricingOverrides for space: ${space.title} (${space._id})`);
    } else {
      logger.info(`ℹ️ Space already up-to-date: ${space.title}`);
    }
  }

  process.exit(0);
}

run().catch(err => {
  logger.error(err);
  process.exit(1);
});
