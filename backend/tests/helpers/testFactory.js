// backend/tests/helpers/testFactory.js
// Factory helpers to create test fixtures in MongoMemoryServer
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import jwt from 'jsonwebtoken';
import User from '../../models/User.js';
import Booking from '../../models/Booking.js';
import ParkingSpace from '../../models/ParkingSpace.js';

// ─── Users ──────────────────────────────────────────────────────────────────

export const createBuyer = async (overrides = {}) => {
  const hash = await bcrypt.hash('Password123!', 10);
  return User.create({
    name: 'Test Buyer',
    email: `buyer_${Date.now()}_${Math.random().toString(36).substring(7)}@test.com`,
    password: hash,
    role: 'buyer',
    isVerified: true,
    isActive: true,
    tokenVersion: 0,
    ...overrides,
  });
};

export const createSeller = async (overrides = {}) => {
  const hash = await bcrypt.hash('Password123!', 10);
  return User.create({
    name: 'Test Seller',
    email: `seller_${Date.now()}_${Math.random().toString(36).substring(7)}@test.com`,
    password: hash,
    role: 'seller',
    isVerified: true,
    isActive: true,
    tokenVersion: 0,
    ...overrides,
  });
};

export const createAdmin = async (overrides = {}) => {
  const hash = await bcrypt.hash('AdminPass123!', 10);
  return User.create({
    name: 'Test Admin',
    email: `admin_${Date.now()}_${Math.random().toString(36).substring(7)}@test.com`,
    password: hash,
    role: 'buyer',
    isAdmin: true,
    isVerified: true,
    isActive: true,
    tokenVersion: 0,
    ...overrides,
  });
};

// ─── Tokens ──────────────────────────────────────────────────────────────────

export const generateAccessToken = (user) =>
  jwt.sign(
    { id: user._id.toString(), tv: user.tokenVersion || 0, role: user.role },
    process.env.JWT_SECRET,
    { expiresIn: '15m' }
  );

export const authHeader = (user) => ({
  Authorization: `Bearer ${generateAccessToken(user)}`,
});

// ─── Parking Spaces ──────────────────────────────────────────────────────────

export const createParkingSpace = async (seller, overrides = {}) => {
  return ParkingSpace.create({
    title: 'Test Parking Space',
    owner: seller._id,
    location: {
      type: 'Point',
      coordinates: [77.5946, 12.9716], // Bangalore [lng, lat]
    },
    address: {
      street: '123 Test Street',
      city: 'Bengaluru',
      state: 'Karnataka',
      zipCode: '560001',
      country: 'India',
    },
    totalSpots: 10,
    availableSpots: 10,
    vehicleSpots: {
      twoWheeler: 5,
      fourWheeler: 10,
      heavyWheeler: 0,
    },
    isOnline: true,
    isActive: true,
    pricing: {
      hourly: {
        fourWheeler: {
          rate: 50,
          slabs: [
            { fromHour: 0, toHour: 24, price: 50, type: 'increment' },
          ],
        },
      },
    },
    ...overrides,
  });
};

// ─── Bookings ─────────────────────────────────────────────────────────────────

export const createBooking = async (buyer, parkingSpace, overrides = {}) => {
  const startTime = new Date();
  startTime.setHours(startTime.getHours() + 24);
  const endTime = new Date(startTime);
  endTime.setHours(endTime.getHours() + 2);

  return Booking.create({
    user: buyer._id,
    parkingSpace: parkingSpace._id,
    startTime,
    endTime,
    vehicleType: 'fourWheeler',
    vehicleNumber: 'KA01AB1234',
    totalPrice: 100,
    status: 'confirmed',
    paymentStatus: 'paid',
    chargesApplied: true,
    financialBreakdown: {
      baseRate: 100,
      customerPaid: 100,
      vendorEarning: 85,
      platformFee: 15,
    },
    ...overrides,
  });
};
