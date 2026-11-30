import axios from 'axios';
import { faker } from '@faker-js/faker';
import { logger } from '../utils/logger.js';

const BASE_URL = 'http://localhost:5000/api';

async function delay(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function runJourney() {
  logger.info("🚀 Starting Phase 1: Business-critical workflow validation...");
  
  try {
    const userEmail = faker.internet.email();
    const userPassword = 'Password123!';
    
    // 1. Register
    logger.info("1. Registering user...");
    const regStartTime = Date.now();
    const regRes = await axios.post(`${BASE_URL}/auth/register`, {
      name: faker.person.fullName(),
      email: userEmail,
      password: userPassword,
      role: 'buyer',
      phone: '99' + faker.string.numeric(8)
    });
    logger.info(`✅ Register OK (${Date.now() - regStartTime}ms)`);
    
    // 2. Login
    logger.info("2. Logging in...");
    const loginStartTime = Date.now();
    const loginRes = await axios.post(`${BASE_URL}/auth/login`, {
      email: userEmail,
      password: userPassword
    });
    const token = loginRes.data.token;
    logger.info(`✅ Login OK (${Date.now() - loginStartTime}ms)`);
    
    // 3. Search Parking
    logger.info("3. Searching parking ($geoNear)...");
    const searchStartTime = Date.now();
    // Use some generic coordinates, relying on DB having any data, or just fetch list
    const searchRes = await axios.get(`${BASE_URL}/parking?latitude=28.7041&longitude=77.1025&radius=5000`);
    logger.info(`✅ Search OK (${Date.now() - searchStartTime}ms), found ${searchRes.data.data?.length || 0} spaces`);
    
    if (!searchRes.data.data || searchRes.data.data.length === 0) {
      logger.info("⚠️ No parking spaces found. Skipping booking flow. (Did you seed the database?)");
      return;
    }
    
    const spaceId = searchRes.data.data[0]._id;
    
    // 4. Check Availability
    logger.info(`4. Checking availability for ${spaceId}...`);
    const availStartTime = Date.now();
    const availRes = await axios.get(`${BASE_URL}/parking/${spaceId}/availability`);
    logger.info(`✅ Availability OK (${Date.now() - availStartTime}ms)`);
    
    // 5. Hold Slot
    logger.info(`5. Holding slot...`);
    const holdStartTime = Date.now();
    const holdRes = await axios.post(`${BASE_URL}/booking/hold-slot`, {
      parkingSpace: spaceId,
      startTime: new Date().toISOString(),
      endTime: new Date(Date.now() + 3600000).toISOString(), // +1 hour
      vehicleType: 'twoWheeler'
    }, { headers: { Authorization: `Bearer ${token}` } });
    logger.info(`✅ Hold Slot OK (${Date.now() - holdStartTime}ms) - Hold ID: ${holdRes.data.reservationId}`);
    
    // 6. Create Booking
    logger.info(`6. Creating booking...`);
    const bookStartTime = Date.now();
    const bookRes = await axios.post(`${BASE_URL}/booking`, {
      parkingSpace: spaceId,
      reservationId: holdRes.data.reservationId,
      vehicleType: 'twoWheeler',
      vehicleNumber: 'KA01AB1234',
      startTime: new Date().toISOString(),
      endTime: new Date(Date.now() + 3600000).toISOString(),
      totalAmount: 50
    }, { headers: { Authorization: `Bearer ${token}` } });
    logger.info(`✅ Create Booking OK (${Date.now() - bookStartTime}ms) - Booking ID: ${bookRes.data.data._id}`);
    
    logger.info("🎉 Phase 1 E2E Journey completed successfully.");
    
  } catch (err) {
    logger.error("❌ Journey failed!");
    if (err.response) {
      logger.error(`Status: ${err.response.status}`);
      logger.error(`Data:`, err.response.data);
    } else {
      logger.error(err.message);
    }
  }
}

runJourney();
