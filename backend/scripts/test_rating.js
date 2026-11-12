import mongoose from 'mongoose';
import dotenv from 'dotenv';
import Rating from '../models/Rating.js';
import Booking from '../models/Booking.js';
import User from '../models/User.js';
import ParkingSpace from '../models/ParkingSpace.js';
import { logger } from '../utils/logger.js';

dotenv.config();

const run = async () => {
  try {
    logger.info("Connecting to mongodb...");
    if (!process.env.MONGODB_URI) {
      throw new Error("MONGODB_URI environment variable is required to run this script.");
    }
    await mongoose.connect(process.env.MONGODB_URI);

    logger.info("Connected. Querying...");
    const ratings = await Rating.find({ toUser: "64a23b9d0f1a2c001f2e8c22" }) // random valid objectid format
      .populate('fromUser', 'name email')
      .populate('booking', 'status')
      .populate('parkingSpace')
      .sort({ createdAt: -1 });
      
    logger.info("Success!", ratings.length);
  } catch (err) {
    logger.error("Crash:", err.message);
  } finally {
    mongoose.disconnect();
  }
};

run();
