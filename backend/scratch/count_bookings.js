import 'dotenv/config';
import mongoose from 'mongoose';
import Booking from '../models/Booking.js';
import { logger } from '../utils/logger.js';

async function check() {
  await mongoose.connect(process.env.MONGODB_URI);
  logger.info('Total bookings:', await Booking.countDocuments());
  logger.info('Overdue bookings:', await Booking.countDocuments({ status: 'overdue' }));
  logger.info('Active bookings:', await Booking.countDocuments({ status: 'active' }));
  logger.info('Accepted bookings:', await Booking.countDocuments({ status: 'accepted' }));
  logger.info('Pending bookings:', await Booking.countDocuments({ status: 'pending' }));
  process.exit(0);
}
check();
