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

async function runVehicleRace() {
  logger.info("🚀 Starting vehicle double-booking race test...");
  logger.info("📋 Scenario: Same vehicle number booked concurrently into TWO different parking spaces");

  // 1. Get at least 2 parking spaces
  logger.info("Finding at least 2 parking spaces...");
  const searchRes = await axios.get(`${BASE_URL}/parking?latitude=28.7041&longitude=77.1025&radius=5000`);
  if (!searchRes.data.data || searchRes.data.data.length < 2) {
    logger.error("Need at least 2 parking spaces. Run the seeder first.");
    return;
  }
  const spaces = searchRes.data.data.slice(0, 2);
  const space1Id = spaces[0]._id;
  const space2Id = spaces[1]._id;
  logger.info(`✅ Using spaces: ${space1Id} and ${space2Id}`);

  // 2. Prepare N concurrent buyers
  const N = 10;
  logger.info(`Preparing ${N} concurrent buyers...`);
  const tokens = [];
  for (let i = 0; i < N; i++) {
    const t = await createUserAndLogin();
    tokens.push(t);
  }

  const startTime = new Date().toISOString();
  const endTime = new Date(Date.now() + 3600000).toISOString();
  const vehicleNumber = 'UK07DF3997'; // Same vehicle for all concurrent bookings

  logger.info(`Firing ${N} simultaneous hold-slot requests (split across 2 spaces)...`);

  // 3. Fire hold-slot concurrently — alternate between space1 and space2
  const holdPromises = tokens.map((token, idx) => {
    const spaceId = idx % 2 === 0 ? space1Id : space2Id; // Alternate spaces
    return axios.post(`${BASE_URL}/booking/hold-slot`, {
      parkingSpace: spaceId,
      startTime,
      endTime,
      vehicleType: 'twoWheeler'
    }, { headers: { Authorization: `Bearer ${token}` } })
    .then(res => ({
      token,
      reservationId: res.data.reservationId,
      spaceId,
      success: true
    }))
    .catch(err => ({
      error: err.response?.data?.message || err.message,
      success: false
    }));
  });

  const holdResults = await Promise.all(holdPromises);
  const successfulHolds = holdResults.filter(r => r.success);
  logger.info(`✅ Hold results: ${successfulHolds.length} succeeded, ${N - successfulHolds.length} failed.`);

  if (successfulHolds.length === 0) {
    logger.error("All holds failed. Cannot proceed with booking race.");
    return;
  }

  // 4. Fire create-booking concurrently for all successful holds — ALL with same vehicleNumber
  logger.info(`Firing simultaneous create-booking requests (${successfulHolds.length} concurrent) with same vehicle number "${vehicleNumber}"...`);
  const bookPromises = successfulHolds.map(hold =>
    axios.post(`${BASE_URL}/booking`, {
      parkingSpace: hold.spaceId,
      reservationId: hold.reservationId,
      vehicleType: 'twoWheeler',
      vehicleNumber, // Same vehicle number — this is the key test
      startTime,
      endTime,
      totalAmount: 50
    }, { headers: { Authorization: `Bearer ${hold.token}` } })
    .then(res => ({ success: true, data: res.data, spaceId: hold.spaceId }))
    .catch(err => ({
      success: false,
      error: err.response?.data?.message || err.message,
      spaceId: hold.spaceId,
      status: err.response?.status
    }))
  );

  const bookResults = await Promise.all(bookPromises);
  const successfulBooks = bookResults.filter(r => r.success);
  const conflicts = bookResults.filter(r => !r.success && r.status === 409);

  logger.info(`\n🏁 Race finished!`);
  logger.info(`Expected successful bookings: 1 (only first to lock the vehicle should succeed)`);
  logger.info(`Actual successful bookings: ${successfulBooks.length}`);
  logger.info(`Conflicts (409): ${conflicts.length}`);

  if (successfulBooks.length > 1) {
    logger.error(`\n🚨 FATAL: Vehicle double-booking occurred! ${successfulBooks.length} bookings were created for the same vehicle in the same time window.`);
    successfulBooks.forEach((b, i) => {
      logger.error(`  - Booking ${i + 1}: space=${b.spaceId}, id=${b.data?.data?._id || 'unknown'}`);
    });
  } else if (successfulBooks.length === 1) {
    logger.info(`\n✅ PASSED: Only 1 booking was created for vehicle "${vehicleNumber}". Vehicle overlap validator is working correctly.`);
    logger.info(`  Successful booking: space=${successfulBooks[0].spaceId}, id=${successfulBooks[0].data?.data?._id || 'unknown'}`);
    if (conflicts.length > 0) {
      logger.info(`  ${conflicts.length} concurrent attempts were rejected with HTTP 409 (Conflict) as expected.`);
    }
  } else {
    logger.info(`\n⚠️ No bookings succeeded. Check server logs for errors.`);
    if (conflicts.length > 0) {
      logger.info(`  ${conflicts.length} attempts returned 409 Conflict.`);
    }
  }
}

runVehicleRace();
