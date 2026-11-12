import mongoose from "mongoose";
import dotenv from "dotenv";
import User from "../models/User.js";
import { logger } from '../utils/logger.js';

dotenv.config();

const seedSuperAdmin = async () => {
  try {
    const email = process.env.SUPERADMIN_EMAIL;
    const password = process.env.SUPERADMIN_PASSWORD;

    if (!email || !password) {
      throw new Error(
        "SUPERADMIN_EMAIL and SUPERADMIN_PASSWORD environment variables are required. " +
        "Set them (a strong, unique password) before running this script — never hardcode a default here."
      );
    }
    if (password.length < 12) {
      throw new Error("SUPERADMIN_PASSWORD must be at least 12 characters.");
    }

    await mongoose.connect(process.env.MONGODB_URI);

    let user = await User.findOne({ email });

    if (user) {
      logger.info("⚠️ Super admin already exists → updating...");

      // ✅ IMPORTANT: use plain password (pre-save will hash)
      user.password = password;

      user.name = "Super Admin";
      user.isAdmin = true;
      user.isSuperAdmin = true;
      user.isActive = true;
      user.isVerified = true;
      user.phoneVerified = true;
      user.kycStatus = "approved";

      await user.save();

      logger.info("✅ Super Admin Updated:", user.email);
    } else {
      logger.info("🚀 Creating new super admin...");

      // ✅ DO NOT HASH manually (pre-save will handle it)
      user = await User.create({
        name: "Super Admin",
        email,
        password, // ✅ plain (pre-save hook hashes it)
        isAdmin: true,
        isSuperAdmin: true,
        isActive: true,
        isVerified: true,
        phoneVerified: true,
        kycStatus: "approved"
      });

      logger.info("✅ Super Admin Created:", user.email);
    }

    process.exit();
  } catch (err) {
    logger.error(err);
    process.exit(1);
  }
};

seedSuperAdmin();