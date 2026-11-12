import mongoose from "mongoose";
import { faker } from "@faker-js/faker";
import dotenv from "dotenv";
import User from "../models/User.js";
import ParkingSpace from "../models/ParkingSpace.js";
import Booking from "../models/Booking.js";
import { logger } from '../utils/logger.js';

dotenv.config();

mongoose.connect(process.env.MONGODB_URI);

const NUM_USERS = 10000;
const NUM_PARKING_SPACES = 5000;
const NUM_BOOKINGS = 50000;

const generateFakeUser = () => {
  return {
    name: faker.person.fullName(),
    email: faker.internet.email(),
    password: faker.internet.password(), 
    phone: faker.phone.number(),
    address: faker.location.streetAddress(),
    city: faker.location.city(),
    country: faker.location.country(),
    role: faker.helpers.arrayElement(["buyer", "seller"]),
    createdAt: faker.date.past(),
  };
};

const generateFakeParkingSpace = (ownerId) => {
  return {
    owner: ownerId,
    title: faker.company.name() + " Parking",
    isOnline: true,
    description: faker.lorem.sentence(),
    location: {
      type: "Point",
      coordinates: [
        faker.location.longitude(),
        faker.location.latitude()
      ],
    },
    address: {
      street: faker.location.streetAddress(),
      city: faker.location.city(),
      state: faker.location.state(),
      zipCode: faker.location.zipCode('######'),
      country: "India",
    },
    totalSpots: faker.number.int({ min: 10, max: 100 }),
    availableSpots: faker.number.int({ min: 5, max: 50 }),
    vehicleSpots: {
      twoWheeler: faker.number.int({ min: 5, max: 50 }),
      fourWheeler: faker.number.int({ min: 5, max: 50 }),
      heavyWheeler: faker.number.int({ min: 0, max: 10 }),
    },
    pricing: {
      hourly: {
        twoWheeler: { slabs: [{ fromHour: 0, toHour: 24, price: faker.number.int({ min: 10, max: 50 }), type: "fixed" }] },
        fourWheeler: { slabs: [{ fromHour: 0, toHour: 24, price: faker.number.int({ min: 20, max: 100 }), type: "fixed" }] },
        heavyWheeler: { slabs: [{ fromHour: 0, toHour: 24, price: faker.number.int({ min: 50, max: 200 }), type: "fixed" }] },
      }
    },
    status: "active",
    parkingType: faker.helpers.arrayElement(["private", "home", "government"]),
    amenities: faker.helpers.arrayElements(["covered", "security", "cctv"], 2),
    createdAt: faker.date.past(),
  };
};

const runSeeder = async () => {
  try {
    logger.info("Starting seeder...");
    
    // 1. Seed Users
    logger.info(`Seeding ${NUM_USERS} users...`);
    const users = [];
    for (let i = 0; i < NUM_USERS; i++) {
      users.push(generateFakeUser());
    }
    const insertedUsers = await User.insertMany(users);
    logger.info("✅ Users seeded.");
    
    // Filter sellers
    const sellers = insertedUsers.filter(u => u.role === "seller");
    const buyers = insertedUsers.filter(u => u.role === "buyer");
    
    // 2. Seed Parking Spaces
    logger.info(`Seeding ${NUM_PARKING_SPACES} parking spaces...`);
    const spaces = [];
    for (let i = 0; i < NUM_PARKING_SPACES; i++) {
      const randomSeller = faker.helpers.arrayElement(sellers);
      spaces.push(generateFakeParkingSpace(randomSeller._id));
    }
    const insertedSpaces = await ParkingSpace.insertMany(spaces);
    logger.info("✅ Parking spaces seeded.");
    
    // 3. Seed Bookings
    logger.info(`Seeding ${NUM_BOOKINGS} bookings...`);
    // Note: To avoid memory overload, we might do this in batches.
    const batchSize = 5000;
    for (let b = 0; b < NUM_BOOKINGS; b += batchSize) {
      const bookings = [];
      for (let i = 0; i < batchSize; i++) {
        const randomBuyer = faker.helpers.arrayElement(buyers);
        const randomSpace = faker.helpers.arrayElement(insertedSpaces);
        
        bookings.push({
          user: randomBuyer._id,
          parkingSpace: randomSpace._id,
          status: faker.helpers.arrayElement(["completed", "cancelled"]),
          totalAmount: faker.number.int({ min: 50, max: 500 }),
          startTime: faker.date.recent(),
          endTime: faker.date.soon(),
          vehicleType: faker.helpers.arrayElement(["twoWheeler", "fourWheeler"]),
          vehicleNumber: faker.vehicle.vrm(),
        });
      }
      await Booking.insertMany(bookings);
      logger.info(`Seeded ${b + batchSize} bookings...`);
    }
    
    logger.info("✅ Seeding complete.");
    process.exit(0);
  } catch (err) {
    logger.error("❌ Error seeding database:", err);
    process.exit(1);
  }
};

runSeeder();
