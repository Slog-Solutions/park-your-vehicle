import mongoose from 'mongoose';
import dotenv from 'dotenv';
import Rating from './models/Rating.js';
import Booking from './models/Booking.js';
import User from './models/User.js';
import ParkingSpace from './models/ParkingSpace.js';

dotenv.config();

const run = async () => {
  try {
    console.log("Connecting to mongodb...");
    await mongoose.connect(process.env.MONGODB_URI || "mongodb+srv://SLOG:aVTJUIBvSraMwARc@cluster0.ii34a.mongodb.net/");
    
    console.log("Connected. Querying...");
    const ratings = await Rating.find({ toUser: "64a23b9d0f1a2c001f2e8c22" }) // random valid objectid format
      .populate('fromUser', 'name email')
      .populate('booking', 'status')
      .populate('parkingSpace')
      .sort({ createdAt: -1 });
      
    console.log("Success!", ratings.length);
  } catch (err) {
    console.error("Crash:", err.message);
  } finally {
    mongoose.disconnect();
  }
};

run();
