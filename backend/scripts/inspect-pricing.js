import mongoose from 'mongoose';
import dotenv from 'dotenv';
import { logger } from '../utils/logger.js';
dotenv.config();

mongoose.connect(process.env.MONGODB_URI)
  .then(() => logger.info('Connected to MongoDB'))
  .catch(err => { logger.error('DB error:', err); process.exit(1); });

const inspect = async () => {
  const ParkingSpace = (await import('../models/ParkingSpace.js')).default;

  const space = await ParkingSpace.findById('6a5e17c9369c3a2fb6cb4c11');
  if (!space) { logger.info('NOT FOUND'); process.exit(1); }

  logger.info('\n=== test 123 pricing ===');
  logger.info(JSON.stringify(space.pricing, null, 2));
  logger.info('\n=== vehicleSpots ===');
  logger.info(JSON.stringify(space.vehicleSpots, null, 2));
  logger.info('\n=== pricingOverrides ===');
  logger.info(JSON.stringify(space.pricingOverrides, null, 2));
  logger.info('\n=== totalSpots, pricePerHour, priceParking ===');
  logger.info({ totalSpots: space.totalSpots, pricePerHour: space.pricePerHour, priceParking: space.priceParking, discount: space.discount });

  await mongoose.connection.close();
  process.exit(0);
};

inspect();
