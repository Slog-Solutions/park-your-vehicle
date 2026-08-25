import 'dotenv/config';
import mongoose from 'mongoose';
import Booking from '../models/Booking.js';

async function check() {
  await mongoose.connect(process.env.MONGODB_URI);
  console.log('Total bookings:', await Booking.countDocuments());
  console.log('Overdue bookings:', await Booking.countDocuments({ status: 'overdue' }));
  console.log('Active bookings:', await Booking.countDocuments({ status: 'active' }));
  console.log('Accepted bookings:', await Booking.countDocuments({ status: 'accepted' }));
  console.log('Pending bookings:', await Booking.countDocuments({ status: 'pending' }));
  process.exit(0);
}
check();
