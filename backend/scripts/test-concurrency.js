import mongoose from 'mongoose';
import jwt from 'jsonwebtoken';
import axios from 'axios';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.join(__dirname, '.env') });

const MONGODB_URI = process.env.MONGODB_URI;
const JWT_SECRET = process.env.JWT_SECRET;
const BASE_URL = 'http://localhost:5000'; // assuming local backend running

import User from '../models/User.js';
import ParkingSpace from '../models/ParkingSpace.js';
import { Reservation } from '../models/Reservation.js';

async function runTest() {
  console.log('Connecting to MongoDB...');
  await mongoose.connect(MONGODB_URI);
  console.log('Connected.');

  let parkingSpace = await ParkingSpace.findOne({ title: /test 123/i });
  if (!parkingSpace) {
    parkingSpace = await ParkingSpace.findOne({});
  }
  if (!parkingSpace) {
    console.error('No parking space found at all.');
    process.exit(1);
  }
  const parkingSpaceId = parkingSpace._id.toString();
  console.log(`Found parking space: ${parkingSpace.title} (${parkingSpaceId})`);
  
  // Clear any existing reservations for this parking space to ensure a clean test
  await Reservation.deleteMany({ parkingSpace: parkingSpaceId });
  console.log('Cleared existing reservations for this parking space to start clean.');

  // Create 12 dummy users for the test
  console.log('Creating dummy users...');
  const usersToCreate = Array.from({ length: 12 }).map((_, i) => ({
    name: `TestUser${i}`,
    email: `testuser${i}_${Date.now()}@example.com`,
    password: 'password123',
    phone: `99999999${String(i).padStart(2, '0')}`,
  }));
  const users = await User.insertMany(usersToCreate);
  
  // Generate JWTs for them
  const tokens = users.map(u => jwt.sign({ id: u._id }, JWT_SECRET, { expiresIn: '1d' }));

  // Define tasks
  // 5 users for twoWheeler, 5 for fourWheeler, 2 for heavyWheeler
  const vehicleTypes = [
    ...Array(5).fill('twoWheeler'),
    ...Array(5).fill('fourWheeler'),
    ...Array(2).fill('heavyWheeler')
  ];

  const startTime = new Date();
  startTime.setHours(startTime.getHours() + 1); // 1 hour from now
  startTime.setMinutes(0, 0, 0);
  const endTime = new Date(startTime.getTime() + 30 * 60 * 1000); // 30 min duration

  console.log(`Simulating ${vehicleTypes.length} concurrent requests...`);
  console.log(`Time window: ${startTime.toISOString()} to ${endTime.toISOString()}`);
  
  const promises = vehicleTypes.map((type, i) => {
    return axios.post(`${BASE_URL}/api/booking/hold-slot`, {
      parkingSpaceId,
      vehicleType: type,
      startTime: startTime.toISOString(),
      endTime: endTime.toISOString(),
    }, {
      headers: { Authorization: `Bearer ${tokens[i]}` }
    }).then(res => {
      return { user: i, type, status: 'SUCCESS', data: res.data };
    }).catch(err => {
      return { user: i, type, status: 'FAILED', error: err.response?.data?.message || err.message };
    });
  });

  const results = await Promise.all(promises);

  console.log('\n--- CONCURRENCY TEST RESULTS ---');
  let successCount = 0;
  let failCount = 0;
  
  const summary = { twoWheeler: 0, fourWheeler: 0, heavyWheeler: 0 };

  results.forEach(r => {
    if (r.status === 'SUCCESS') {
      successCount++;
      summary[r.type]++;
      console.log(`✅ User ${r.user} (${r.type}) -> SUCCESS (Reservation ID: ${r.data.reservationId})`);
    } else {
      failCount++;
      console.log(`❌ User ${r.user} (${r.type}) -> FAILED: ${r.error}`);
    }
  });

  console.log('\n--- SUMMARY ---');
  console.log(`Total Requests: ${vehicleTypes.length}`);
  console.log(`Successful Bookings: ${successCount} (Expected: 3, assuming 1 slot per category)`);
  console.log(`Failed Bookings: ${failCount} (Expected: 9)`);
  console.log(`Breakdown of successes:`);
  console.log(`  Two-Wheelers: ${summary.twoWheeler} (Expected: 1)`);
  console.log(`  Four-Wheelers: ${summary.fourWheeler} (Expected: 1)`);
  console.log(`  Heavy-Wheelers: ${summary.heavyWheeler} (Expected: 1)`);
  
  // Cleanup
  console.log('\nCleaning up dummy users...');
  await User.deleteMany({ _id: { $in: users.map(u => u._id) } });
  
  await mongoose.disconnect();
  console.log('Done.');
}

runTest().catch(console.error);
