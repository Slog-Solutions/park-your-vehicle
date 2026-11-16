import 'dotenv/config';
import mongoose from 'mongoose';
import Booking from '../models/Booking.js';
import User from '../models/User.js';
import { performance } from 'perf_hooks';
import { logger } from '../utils/logger.js';

async function test() {
  await mongoose.connect(process.env.MONGODB_URI);
  
  const user = await User.findOne();
  if (!user) return process.exit(0);

  const start = performance.now();
  const query = { user: user._id };
  const totalCount = await Booking.countDocuments(query);
  const bookings = await Booking.find(query)
    .populate('parkingSpace', 'location address images pricePerHour pricePerDay name state')
    .sort({ createdAt: -1 })
    .skip(0)
    .limit(10);
    
  const end = performance.now();
  
  logger.info(`Time taken: ${(end - start).toFixed(2)} ms`);
  logger.info(`Bookings found: ${bookings.length} / ${totalCount}`);
  
  process.exit(0);
}
test();
