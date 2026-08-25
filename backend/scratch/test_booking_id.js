import 'dotenv/config';
import mongoose from 'mongoose';
import Booking from '../models/Booking.js';
import ParkingSpace from '../models/ParkingSpace.js'; // to register model
import User from '../models/User.js'; // to register model
import { performance } from 'perf_hooks';

async function test() {
  await mongoose.connect(process.env.MONGODB_URI);
  
  // Find a random booking to test with
  const bookingToTest = await Booking.findOne();
  if (!bookingToTest) {
    console.log('No bookings found.');
    process.exit(0);
  }
  
  const id = bookingToTest._id;
  console.log('Testing with booking ID:', id);
  
  const start = performance.now();
  const booking = await Booking.findById(id).populate('parkingSpace').populate('user', 'name email');
  let psTime = 0;
  if (booking) {
    const startPs = performance.now();
    await ParkingSpace.findById(booking.parkingSpace);
    psTime = performance.now() - startPs;
  }
  const end = performance.now();
  
  console.log(`Total time: ${(end - start).toFixed(2)} ms`);
  console.log(`ParkingSpace find time: ${psTime.toFixed(2)} ms`);
  
  process.exit(0);
}
test();
