import mongoose from "mongoose";
import dotenv from "dotenv";
import User from "./models/User.js";

dotenv.config();

const seedSuperAdmin = async () => {
  try {
    await mongoose.connect(process.env.MONGODB_URI);

    const email = "superadmin@gmail.com";

    let user = await User.findOne({ email });

    if (user) {
      console.log("⚠️ Super admin already exists → updating...");

      // ✅ IMPORTANT: use plain password (pre-save will hash)
      user.password = "superadmin@1234";

      user.name = "Super Admin";
      user.isAdmin = true;
      user.isSuperAdmin = true;
      user.isActive = true;
      user.isVerified = true;
      user.phoneVerified = true;
      user.kycStatus = "approved";

      await user.save();

      console.log("✅ Super Admin Updated:", user.email);
    } else {
      console.log("🚀 Creating new super admin...");

      // ✅ DO NOT HASH manually (pre-save will handle it)
      user = await User.create({
        name: "Super Admin",
        email,
        password: "superadmin@1234", // ✅ plain
        isAdmin: true,
        isSuperAdmin: true,
        isActive: true,
        isVerified: true,
        phoneVerified: true,
        kycStatus: "approved"
      });

      console.log("✅ Super Admin Created:", user.email);
    }

    process.exit();
  } catch (err) {
    console.error(err);
    process.exit(1);
  }
};

seedSuperAdmin();