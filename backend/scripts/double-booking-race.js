import axios from 'axios';
import { faker } from '@faker-js/faker';
import { logger } from '../utils/logger.js';

const BASE_URL = 'http://localhost:5000/api';

async function createUserAndLogin() {
  const userEmail = faker.internet.email();
  const userPassword = 'Password123!';
  
  await axios.post(`${BASE_URL}/auth/register`, {
    name: faker.person.fullName(),
    email: userEmail,
    password: userPassword,
    role: 'buyer',
    phone: '99' + faker.string.numeric(8)
  });
  
  const loginRes = await axios.post(`${BASE_URL}/auth/login`, {
    email: userEmail,
    password: userPassword
  });
  
  return loginRes.data.token;
}

async function runRace() {
  logger.info("🚀 Starting Phase 3: Double-booking concurrency race...");

  // 1. Get a parking space
  logger.info("Finding a parking space...");
  const searchRes = await axios.get(`${BASE_URL}/parking?latitude=28.7041&longitude=77.1025&radius=5000`);
  if (!searchRes.data.data || searchRes.data.data.length === 0) {
    logger.error("No parking spaces found. Run the seeder first.");
    return;
  }
  const spaceId = searchRes.data.data[0]._id;
  
  // 2. Prepare 50 concurrent buyers
  const N = 10; // Reduced to 10 for safety/speed on local dev
  logger.info(`Preparing ${N} concurrent buyers...`);
  const tokens = [];
  for (let i = 0; i < N; i++) {
    const t = await createUserAndLogin();
    tokens.push(t);
  }
  
  const startTime = new Date().toISOString();
  const endTime = new Date(Date.now() + 3600000).toISOString();
  
  logger.info(`Firing ${N} simultaneous hold-slot requests for space ${spaceId}...`);
  
  // 3. Fire hold-slot concurrently
  const holdPromises = tokens.map(token => 
    axios.post(`${BASE_URL}/booking/hold-slot`, {
      parkingSpace: spaceId,
      startTime,
      endTime,
      vehicleType: 'twoWheeler'
    }, { headers: { Authorization: `Bearer ${token}` } })
    .then(res => ({ token, reservationId: res.data.reservationId, success: true }))
    .catch(err => ({ error: err.response?.data?.message || err.message, success: false }))
  );
  
  const holdResults = await Promise.all(holdPromises);
  const successfulHolds = holdResults.filter(r => r.success);
  logger.info(`✅ Hold results: ${successfulHolds.length} succeeded, ${N - successfulHolds.length} failed.`);
  
  if (successfulHolds.length === 0) {
    logger.error("All holds failed. Cannot proceed with booking race.");
    return;
  }
  
  // 4. Fire create-booking concurrently for all successful holds
  logger.info(`Firing simultaneous create-booking requests for the successful holds...`);
  const bookPromises = successfulHolds.map(hold => 
    axios.post(`${BASE_URL}/booking`, {
      parkingSpace: spaceId,
      reservationId: hold.reservationId,
      vehicleType: 'twoWheeler',
      vehicleNumber: 'KA01AB1234',
      startTime,
      endTime,
      totalAmount: 50
    }, { headers: { Authorization: `Bearer ${hold.token}` } })
    .then(res => ({ success: true, data: res.data }))
    .catch(err => ({ success: false, error: err.response?.data?.message || err.message }))
  );
  
  const bookResults = await Promise.all(bookPromises);
  const successfulBooks = bookResults.filter(r => r.success);
  
  logger.info(`🏁 Race finished!`);
  logger.info(`Expected successful bookings: 1`);
  logger.info(`Actual successful bookings: ${successfulBooks.length}`);
  
  if (successfulBooks.length > 1) {
    logger.error(`🚨 FATAL: Double booking occurred! ${successfulBooks.length} clients secured the same slot.`);
  } else if (successfulBooks.length === 1) {
    logger.info(`✅ Passed: Only 1 booking was created. Data integrity held.`);
  } else {
    logger.info(`⚠️ All bookings failed or zero created.`);
  }
}

runRace();
