import mongoose from "mongoose";
import dotenv from "dotenv";
import User from "../models/User.js";
import ParkingSpace from "../models/ParkingSpace.js";
import { faker } from "@faker-js/faker";
import { logger } from '../utils/logger.js';

dotenv.config();

const runSingleSeeder = async () => {
  try {
    await mongoose.connect(process.env.MONGODB_URI || process.env.MONGO_URI);
    logger.info("Connected to MongoDB");

    // Create a dummy seller
    const seller = new User({
      name: "Test Seller (E2E Run)",
      email: faker.internet.email(),
      password: "Password123!",
      role: "seller",
      phone: "99" + faker.string.numeric(8)
    });
    await seller.save();
    logger.info("✅ Seeded 1 test seller.");

    // Create a dummy parking space at 28.7041, 77.1025
    const space = new ParkingSpace({
      owner: seller._id,
      title: "Test E2E Parking Space",
      isOnline: true,
      description: "A temporary space for load testing.",
      location: {
        type: "Point",
        coordinates: [77.1025, 28.7041], // [longitude, latitude]
      },
      address: {
        street: "Test St",
        city: "New Delhi",
        state: "Delhi",
        zipCode: "110001",
        country: "India",
      },
      totalSpots: 100,
      availableSpots: 100,
      vehicleSpots: {
        twoWheeler: 100,
        fourWheeler: 100,
        heavyWheeler: 0,
      },
      pricing: {
        hourly: {
          twoWheeler: { slabs: [{ fromHour: 0, toHour: 24, price: 20, type: "fixed" }] },
          fourWheeler: { slabs: [{ fromHour: 0, toHour: 24, price: 50, type: "fixed" }] },
          heavyWheeler: { slabs: [{ fromHour: 0, toHour: 24, price: 100, type: "fixed" }] },
        }
      },
      status: "active",
      parkingType: "private",
    });
    await space.save();
    logger.info(`✅ Seeded 1 test parking space: ${space._id}`);

    process.exit(0);
  } catch (err) {
    logger.error("Error seeding single space:", err);
    process.exit(1);
  }
};

runSingleSeeder();
