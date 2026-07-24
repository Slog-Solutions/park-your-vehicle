
import express from "express";
import dotenv from "dotenv";
dotenv.config({ path: "./.env" });
import UserToken from "../models/UserToken.js";
import { protect, adminOnly, superAdminOnly, adminOrHiredCaptain } from "../middleware/auth.js";
import User from "../models/User.js";
import Booking from "../models/Booking.js";
import ParkingSpace from "../models/ParkingSpace.js";
import seeder from "../seeder.js";
import NotificationService from "../services/NotificationService.js";
import DeviceToken from '../models/DeviceToken.js';
import PartnerClient from '../models/PartnerClient.js';
import crypto from 'crypto';
import { sendParkStatusMail } from "../config/mail.config.js";
import SystemConfig from "../models/SystemConfig.js";

const router = express.Router();

// === NOTIFICATION: SEND PUSH NOTIFICATION ===
router.post("/firebase", async (req, res) => {
  try {
    const {
      title,
      body,
      userId,
      username,
      fullName,
      email,
      userIds,
      deviceToken,
      allUsers
    } = req.body;

    if (!title || !body) {
      return res.status(400).json({ message: "Missing title or body" });
    }

    let tokens = [];

    const getTokensByUserId = async (id) => {
      const docs = await UserToken.find({ userId: id }).select("token -_id");
      return docs.map(d => d.token);
    };

    if (allUsers) {
      const docs = await UserToken.find({}).select("token -_id");
      tokens = docs.map(d => d.token);
    } else if (deviceToken) {
      tokens = [deviceToken];
    } else if (userId) {
      tokens = await getTokensByUserId(userId);
    } else if (username) {
      const user = await User.findOne({ name: username });
      if (!user) return res.status(404).json({ message: "User not found" });
      tokens = await getTokensByUserId(user._id);
    } else if (fullName) {
      const user = await User.findOne({ "kycData.fullName": fullName });
      if (!user) return res.status(404).json({ message: "User not found" });
      tokens = await getTokensByUserId(user._id);
    } else if (email) {
      const user = await User.findOne({ email });
      if (!user) return res.status(404).json({ message: "User not found" });
      tokens = await getTokensByUserId(user._id);
    } else if (Array.isArray(userIds) && userIds.length > 0) {
      const docs = await UserToken.find({ userId: { $in: userIds } }).select("token -_id");
      tokens = docs.map(d => d.token);
    } else {
      return res.status(400).json({ message: "No target specified" });
    }

    if (tokens.length === 0) {
      return res.status(404).json({ message: "No tokens found for target" });
    }

    let response;
    if (tokens.length === 1) {
      response = await NotificationService.sendToDevice(tokens[0], title, body);
    } else {
      response = await NotificationService.sendToMultiple(tokens, title, body);
    }

    return res.json({
      success: true,
      tokensSent: tokens.length,
      response
    });
  } catch (err) {
    console.error("Notification error:", err);
    return res.status(500).json({ message: "Failed to send notification", error: err.message });
  }
});

// === SAVE FCM TOKEN (BASIC) ===
router.post('/save-token-basic', async (req, res) => {
  try {
    const { fcmToken, userId, deviceInfo } = req.body || {};

    console.log('[save-token-basic] payload:', {
      hasFcmToken: !!fcmToken,
      userId: userId ?? null,
      deviceInfo,
      ip: req.ip,
      ts: new Date().toISOString(),
    });

    if (!fcmToken) {
      return res.status(400).json({ success: false, message: 'fcmToken is required' });
    }

    const update = {
      $set: {
        lastSeen: new Date(),
        deviceInfo: deviceInfo ?? null,
      },
      $setOnInsert: {
        createdAt: new Date(),
      },
    };

    if (userId) {
      update.$set.userId = userId;
    }

    const opts = { upsert: true, new: true, setDefaultsOnInsert: true };
    const doc = await DeviceToken.findOneAndUpdate({ token: fcmToken }, update, opts).exec();

    return res.json({
      success: true,
      message: 'Token saved (basic)',
      token: { id: doc._id, userId: doc.userId ?? null, token: doc.token },
    });
  } catch (err) {
    console.error('[save-token-basic] error:', err);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
});

// === ANDROID BASIC SAVE TOKEN ===
router.post('/android-basic-save', async (req, res) => {
  try {
    const { fcmToken, deviceInfo } = req.body || {};

    console.log('[android-basic-save] payload:', {
      hasFcmToken: !!fcmToken,
      deviceInfo,
      ip: req.ip,
      ts: new Date().toISOString(),
    });

    if (!fcmToken) {
      return res.status(400).json({ success: false, message: 'fcmToken is required' });
    }

    const filter = { token: fcmToken };
    const update = {
      $set: { lastSeen: new Date(), deviceInfo: deviceInfo ?? null },
      $setOnInsert: { createdAt: new Date(), userId: null },
    };
    const opts = { upsert: true, new: true, setDefaultsOnInsert: true };

    const doc = await DeviceToken.findOneAndUpdate(filter, update, opts).exec();

    return res.json({
      success: true,
      message: 'Token recorded (android-basic-save)',
      token: { id: doc._id, userId: doc.userId ?? null, token: doc.token },
    });
  } catch (err) {
    console.error('[android-basic-save] error:', err);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
});

// === DEBUG: LIST ALL DEVICE TOKENS ===
router.get('/debug/tokens', protect, adminOnly, async (req, res) => {
  try {
    const limit = Math.min(parseInt(req.query.limit || '200', 10), 2000);
    const docs = await DeviceToken.find({}, { userId: 1, token: 1, deviceInfo: 1, lastSeen: 1 })
      .sort({ lastSeen: -1 })
      .limit(limit)
      .lean()
      .exec();
    return res.json({ success: true, count: docs.length, tokens: docs });
  } catch (err) {
    console.error('[debug/tokens] error:', err);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
});

// === SEED DATABASE ===
router.post("/seed", protect, superAdminOnly, async(req,res) => {
  try{
    console.log("Seeding started...");
    await seeder();
    res.status(200).json({message: "Seeded Successfully"});
  }
  catch(err){
    console.error("Error seeding data:", err);
    res.status(500).json({ error: err.message });
  }
});

// === USERS: CRUD + BULK DELETE ===
router.get("/users", protect, adminOnly, async (req, res) => {
  try {
    const users = await User.find();
    res.json({ users });
  } catch (err) {
    console.error("Error fetching users:", err);
    res.status(500).json({ error: err.message });
  }
});

// === SYSTEM SETTINGS ===
router.get("/settings", protect, adminOnly, async (req, res) => {
  try {
    let config = await SystemConfig.findOne();
    if (!config) {
      config = await SystemConfig.create({});
    }
    res.json({ success: true, config });
  } catch (err) {
    console.error("Error fetching settings:", err);
    res.status(500).json({ error: err.message });
  }
});

router.put("/settings", protect, adminOnly, async (req, res) => {
  try {
    const { globalWalkInReservePercent, globalWalkInReserveMinSlots } = req.body;
    let config = await SystemConfig.findOne();
    if (!config) {
      config = new SystemConfig();
    }
    if (globalWalkInReservePercent !== undefined) config.globalWalkInReservePercent = Number(globalWalkInReservePercent);
    if (globalWalkInReserveMinSlots !== undefined) config.globalWalkInReserveMinSlots = Number(globalWalkInReserveMinSlots);
    
    await config.save();
    res.json({ success: true, config, message: "Settings updated successfully" });
  } catch (err) {
    console.error("Error updating settings:", err);
    res.status(500).json({ error: err.message });
  }
});

router.get("/get-users", protect, adminOnly, async (req, res) => {
  try {
    let {
      isVerified,
      kycStatus,
      isCaptain,
      state,
      city,
      region,
      search,
      page = 1,
      limit = 20,
    } = req.query;

    // ✅ Convert types properly
    page = Number(page) || 1;
    limit = Number(limit) || 20;

    // const query = {};

const query = {
  isSuperAdmin: { $ne: true } // ❌ exclude super admins
};
    // -------------------------
    // Boolean filters
    // -------------------------
    if (isVerified !== undefined) {
      query.isVerified = isVerified === "true";
    }

    if (isCaptain !== undefined) {
      query.isCaptain = isCaptain === "true";
    }

    // -------------------------
    // Exact filters
    // -------------------------
    if (kycStatus) {
      query.kycStatus = kycStatus;
    }

    if (region) {
      query.region = region;
    }

    // -------------------------
    // Location filters (robust)
    // -------------------------
    if (state) {
      query["kycData.state"] = {
        $regex: state.trim(),
        $options: "i",
      };
    }

    if (city) {
      query["kycData.city"] = {
        $regex: city.trim(),
        $options: "i",
      };
    }

    // -------------------------
    // Search filter
    // -------------------------
    if (search) {
      const searchRegex = new RegExp(search.trim(), "i");

      query.$or = [
        { name: searchRegex },
        { email: searchRegex },
        { phone: searchRegex },
      ];
    }

    // -------------------------
    // Pagination
    // -------------------------
    const skip = (page - 1) * limit;

    const [users, total] = await Promise.all([
      User.find(query)
        .select("-password")
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit),

      User.countDocuments(query),
    ]);

    res.status(200).json({
      users,
      total,
      page,
      pages: Math.ceil(total / limit),
    });

  } catch (err) {
    console.error("Error fetching users:", err);
    res.status(500).json({ error: err.message });
  }
});

router.get('/locations', protect, adminOnly, async (req, res) => {
  try {
    const locations = await User.aggregate([
      {
        $project: {
          state: { $ifNull: ["$kycData.state", ""] },
          city: { $ifNull: ["$kycData.city", ""] }
        }
      },
      {
        $match: {
          state: { $ne: "" },
          city: { $ne: "" }
        }
      },
      {
        $group: {
          _id: "$state", // keep original case for now
          cities: { $addToSet: "$city" }
        }
      },
      {
        $project: {
          _id: 0,
          state: "$_id",
          cities: 1
        }
      },
      { $sort: { state: 1 } }
    ]);

    console.log('Locations:', locations); // debug: see what we get
    res.json({ locations });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

router.get("/dashboard-stats", protect, adminOnly, async (req, res) => {
  try {
    const now = new Date();

    // Start of current month
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

    // -------------------------
    // USERS
    // -------------------------
    const totalUsers = await User.countDocuments({ isCaptain: false });
    const totalCaptains = await User.countDocuments({ isCaptain: true });

    const verifiedUsers = await User.countDocuments({ isVerified: true });

    // -------------------------
    // BOOKINGS
    // -------------------------
    const totalBookings = await Booking.countDocuments();

    const activeBookings = await Booking.countDocuments({
      status: { $in: ["confirmed", "pending", "accepted"] },
    });

    const monthlyBookings = await Booking.countDocuments({
      createdAt: { $gte: startOfMonth },
    });

    // -------------------------
    // REVENUE
    // -------------------------
    const revenueData = await Booking.aggregate([
      { $match: { status: "completed" } },
      {
        $group: {
          _id: null,
          total: { $sum: "$totalPrice" },
        },
      },
    ]);

    const revenue = revenueData[0]?.total || 0;

    // Monthly revenue
    const monthlyRevenueData = await Booking.aggregate([
      {
        $match: {
          status: "completed",
          createdAt: { $gte: startOfMonth },
        },
      },
      {
        $group: {
          _id: null,
          total: { $sum: "$totalPrice" },
        },
      },
    ]);

    const monthlyRevenue = monthlyRevenueData[0]?.total || 0;

    // -------------------------
    // PARKING SPACES
    // -------------------------
    const totalSpaces = await ParkingSpace.countDocuments();

    const occupiedSpaces = await ParkingSpace.countDocuments({
      availableSpots: 0,
    });

    // -------------------------
    // RESPONSE
    // -------------------------
    res.status(200).json({
      totalUsers,
      totalCaptains,
      totalBookings,
      monthlyBookings,
      totalSpaces,
      occupiedSpaces,
      activeBookings,
      revenue,
      monthlyRevenue,
      verifiedUsers,
    });

  } catch (err) {
    console.error("Dashboard stats error:", err);
    res.status(500).json({ error: err.message });
  }
});

router.put("/users/:id", protect, adminOnly, async (req, res) => {
  try {
    const { id } = req.params;
    const updateData = req.body;
    const user = await User.findByIdAndUpdate(id, updateData, { new: true, runValidators: true });
    if (!user) return res.status(404).json({ error: "User not found" });
    res.json({ user });
  } catch (err) {
    console.error("Error updating user:", err);
    res.status(500).json({ error: err.message });
  }
});

router.patch("/users/:id/verify", protect, adminOnly, async (req, res) => {
  try {
    const { id } = req.params;
    const { isVerified, kycStatus } = req.body;
    const updateData = {};
    if (isVerified !== undefined) updateData.isVerified = isVerified;
    if (kycStatus) updateData.kycStatus = kycStatus;

    const user = await User.findByIdAndUpdate(id, updateData, { new: true, runValidators: true });
    if (!user) return res.status(404).json({ error: "User not found" });
    res.json({ user });
  } catch (err) {
    console.error("Error verifying user:", err);
    res.status(500).json({ error: err.message });
  }
});

router.delete("/users/:id", protect, adminOnly, async (req, res) => {
  try {
    const { id } = req.params;
    const user = await User.findByIdAndDelete(id);
    if (!user) return res.status(404).json({ error: "User not found" });
    res.json({ message: "User deleted successfully" });
  } catch (err) {
    console.error("Error deleting user:", err);
    res.status(500).json({ error: err.message });
  }
});

router.post("/users/bulk-delete", protect, adminOnly, async (req, res) => {
  try {
    const { ids } = req.body;
    if (!Array.isArray(ids) || ids.length === 0) {
      return res.status(400).json({ error: "Please provide an array of user IDs" });
    }
    const result = await User.deleteMany({ _id: { $in: ids } });
    res.json({ deletedCount: result.deletedCount });
  } catch (err) {
    console.error("Error bulk deleting users:", err);
    res.status(500).json({ error: err.message });
  }
});

// === BOOKINGS: CRUD + BULK DELETE ===
router.get("/bookings", protect, adminOnly, async (req, res) => {
  try {
    const bookings = await Booking.find()
      .populate("user", "name email")
      .populate("parkingSpace", "title address location pricePerHour");
    res.json({ bookings });
  } catch (err) {
    console.error("Error fetching bookings:", err);
    res.status(500).json({ error: err.message });
  }
});

router.put("/bookings/:id", protect, adminOnly, async (req, res) => {
  try {
    const { id } = req.params;
    const updateData = req.body;
    const booking = await Booking.findByIdAndUpdate(id, updateData, { new: true, runValidators: true });
    if (!booking) return res.status(404).json({ error: "Booking not found" });
    res.json({ booking });
  } catch (err) {
    console.error("Error updating booking:", err);
    res.status(500).json({ error: err.message });
  }
});

router.patch("/bookings/:id/status", protect, adminOnly, async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;
    const booking = await Booking.findByIdAndUpdate(id, { status }, { new: true, runValidators: true });
    if (!booking) return res.status(404).json({ error: "Booking not found" });
    res.json({ booking });
  } catch (err) {
    console.error("Error updating booking status:", err);
    res.status(500).json({ error: err.message });
  }
});

router.delete("/bookings/:id", protect, adminOnly, async (req, res) => {
  try {
    const { id } = req.params;
    const booking = await Booking.findByIdAndDelete(id);
    if (!booking) return res.status(404).json({ error: "Booking not found" });
    res.json({ message: "Booking deleted successfully" });
  } catch (err) {
    console.error("Error deleting booking:", err);
    res.status(500).json({ error: err.message });
  }
});

router.post("/bookings/bulk-delete", protect, adminOnly, async (req, res) => {
  try {
    const { ids } = req.body;
    if (!Array.isArray(ids) || ids.length === 0) {
      return res.status(400).json({ error: "Please provide an array of booking IDs" });
    }
    const result = await Booking.deleteMany({ _id: { $in: ids } });
    res.json({ deletedCount: result.deletedCount });
  } catch (err) {
    console.error("Error bulk deleting bookings:", err);
    res.status(500).json({ error: err.message });
  }
});

// === PARKING SPACES: CRUD + BULK DELETE ===
router.get("/parkingspaces", protect, adminOnly, async (req, res) => {
  try {
    const spaces = await ParkingSpace.find()
      .populate("owner", "name email")
      .lean();
    res.json({ spaces });
  } catch (err) {
    console.error("Error fetching parking spaces:", err);
    res.status(500).json({ error: err.message });
  }
});

// router.put("/parkingspaces/:id", protect, adminOnly, async (req, res) => {
//   try {
//     const { id } = req.params;
//     const updateData = req.body;
//     const space = await ParkingSpace.findByIdAndUpdate(id, updateData, { new: true, runValidators: true });
//     if (!space) return res.status(404).json({ error: "Parking space not found" });
//     res.json({ space });
//   } catch (err) {
//     console.error("Error updating parking space:", err);
//     res.status(500).json({ error: err.message });
//   }
// });


router.put("/parkingspaces/:id", protect, adminOrHiredCaptain, async (req, res) => {
  try {
    const { id } = req.params;
    const updateData = req.body;

    console.log("🔧 Admin updating parking:", id);
    console.log("📦 Incoming updateData:", updateData);

    // ✅ Get existing data
    const existingSpace = await ParkingSpace.findById(id).populate("owner");

    if (!existingSpace) {
      console.log("❌ Parking not found");
      return res.status(404).json({ error: "Parking space not found" });
    }

    const oldStatus = existingSpace.status;
    console.log("📌 Old Status:", oldStatus);

    // ✅ Update parking
    const space = await ParkingSpace.findByIdAndUpdate(
      id,
      updateData,
      { new: true, runValidators: true }
    ).populate("owner");

    const newStatus = space.status;
    console.log("📌 New Status:", newStatus);

    // 🎯 Check status change
    if (oldStatus !== newStatus) {
      console.log("🚀 Status changed → triggering notification + email");

      const owner = space.owner;

      console.log("👤 Owner:", {
        id: owner._id,
        email: owner.email,
        name: owner.name,
      });

      // =========================
      // 🔔 PUSH NOTIFICATION
      // =========================


const tokensDoc = await UserToken.find({ userId: owner._id });
const tokens = tokensDoc.map(t => t.token);

      console.log("📱 Tokens found:", tokens.length);

      let title = "";
      let body = "";

      if (newStatus === "submitted") {
        title = " Park Submitted Successfully";
        body = "Your parking is submitted. You can now start parking services.";
      }

      if (newStatus === "approved") {
        title = " Park Approved";
        body = "Your parking is now live and visible to users.";
      }

      if (newStatus === "rejected") {
        title = " Park Rejected";
        body = "Your parking submission was rejected. Please review and update.";
      }

      if (newStatus === "active") {
  title = " Park is Now Active";
  body = "Your parking is now active and users can start booking.";
}

      if (newStatus === "inactive") {
  title = " Park is Now In-Active";
  body = "Your parking is now in-active.";
}

      if (tokens.length > 0 && title) {
        try {
          console.log("📤 Sending push notification...");
          
          const response = await NotificationService.sendToMultiple(
            tokens,
            title,
            body,
            {
              type: "PARK_STATUS_UPDATE",
              parkId: space._id.toString(),
              status: newStatus,
            }
          );

console.log("📊 FULL Firebase Response:", JSON.stringify(response, null, 2));

        } catch (err) {
          console.error("❌ Notification failed:", err.message);
        }
      } else {
        console.log("⚠️ No tokens or title missing → notification skipped");
      }

      // =========================
      // 📧 EMAIL
      // =========================
      if (title) {
        try {
          console.log("📧 Sending email to:", owner.email);

          await sendParkStatusMail({
            email: owner.email,
            name: owner.name,
            parkName: space.title,
            status: newStatus,
          });

          console.log("✅ Email sent successfully");

        } catch (err) {
          console.error("❌ Email failed:", err.message);
        }
      } else {
        console.log("⚠️ Email skipped (no title)");
      }

    } else {
      console.log("ℹ️ Status not changed → no notification/email");
    }

    return res.json({
      success: true,
      message: "Parking space updated successfully",
      space,
    });

  } catch (err) {
    console.error("❌ Error updating parking space:", err);
    res.status(500).json({ error: err.message });
  }
});



router.patch("/parkingspaces/:id/status", protect, adminOrHiredCaptain, async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;
    const space = await ParkingSpace.findByIdAndUpdate(id, { status }, { new: true, runValidators: true });
    if (!space) return res.status(404).json({ error: "Parking space not found" });
    res.json({ space });
  } catch (err) {
    console.error("Error updating parking space status:", err);
    res.status(500).json({ error: err.message });
  }
});

router.delete("/parkingspaces/:id", protect, adminOrHiredCaptain, async (req, res) => {
  try {
    const { id } = req.params;
    const space = await ParkingSpace.findByIdAndDelete(id);
    if (!space) return res.status(404).json({ error: "Parking space not found" });
    res.json({ message: "Parking space deleted successfully" });
  } catch (err) {
    console.error("Error deleting parking space:", err);
    res.status(500).json({ error: err.message });
  }
});

router.post("/parkingspaces/bulk-delete", protect, adminOrHiredCaptain, async (req, res) => {
  try {
    const { ids } = req.body;
    if (!Array.isArray(ids) || ids.length === 0) {
      return res.status(400).json({ error: "Please provide an array of parking space IDs" });
    }
    const result = await ParkingSpace.deleteMany({ _id: { $in: ids } });
    res.json({ deletedCount: result.deletedCount });
  } catch (err) {
    console.error("Error bulk deleting parking spaces:", err);
    res.status(500).json({ error: err.message });
  }
});

// === DEBUG: OVERVIEW ===
router.get("/debug", protect, adminOnly, async (req, res) => {
  try {
    const userCount = await User.countDocuments();
    const bookingCount = await Booking.countDocuments();
    const spaceCount = await ParkingSpace.countDocuments();
    res.json({
      users: userCount,
      bookings: bookingCount,
      parkingSpaces: spaceCount,
      models: {
        User: User.modelName,
        Booking: Booking.modelName,
        ParkingSpace: ParkingSpace.modelName
      }
    });
  } catch (err) {
    console.error("Debug error:", err);
    res.status(500).json({ error: err.message });
  }
});

// === PARTNER CLIENTS: CREATE/LIST/UPDATE/ROTATE ===
const hashSecret = (v) => crypto.createHash('sha256').update(String(v)).digest('hex');

router.post('/partners', protect, adminOnly, async (req, res) => {
  try {
    const { name, code, allowedIps = [], scopes = [] } = req.body || {};
    if (!name || !code) {
      return res.status(400).json({ message: 'name and code are required' });
    }

    const normalizedCode = String(code).toLowerCase().trim();
    const apiKey = `pk_${normalizedCode}_${crypto.randomBytes(16).toString('hex')}`;
    const apiSecret = `ps_${crypto.randomBytes(24).toString('hex')}`;
    const webhookSigningSecret = `pwh_${crypto.randomBytes(24).toString('hex')}`;

    const partner = await PartnerClient.create({
      name: String(name).trim(),
      code: normalizedCode,
      apiKeyHash: hashSecret(apiKey),
      apiSecretHash: hashSecret(apiSecret),
      webhookSigningSecret,
      isActive: true,
      allowedIps: Array.isArray(allowedIps) ? allowedIps : [],
      scopes: Array.isArray(scopes) ? scopes : [],
    });

    return res.status(201).json({
      message: 'Partner client created',
      partner: {
        id: partner._id,
        name: partner.name,
        code: partner.code,
        isActive: partner.isActive,
        allowedIps: partner.allowedIps,
        scopes: partner.scopes,
      },
      credentials: { apiKey, apiSecret, webhookSigningSecret },
    });
  } catch (error) {
    console.error('[admin partners create] error', error);
    return res.status(500).json({ message: 'Failed to create partner', error: error.message });
  }
});

router.get('/partners', protect, adminOnly, async (req, res) => {
  try {
    const partners = await PartnerClient.find().sort('-createdAt').lean();
    return res.status(200).json({
      partners: partners.map((p) => ({
        id: p._id,
        name: p.name,
        code: p.code,
        isActive: p.isActive,
        allowedIps: p.allowedIps || [],
        scopes: p.scopes || [],
        createdAt: p.createdAt,
        updatedAt: p.updatedAt,
      })),
    });
  } catch (error) {
    console.error('[admin partners list] error', error);
    return res.status(500).json({ message: 'Failed to list partners', error: error.message });
  }
});

router.patch('/partners/:id', protect, adminOnly, async (req, res) => {
  try {
    const { id } = req.params;
    const { isActive, allowedIps, scopes, name } = req.body || {};
    const update = {};
    if (typeof isActive === 'boolean') update.isActive = isActive;
    if (Array.isArray(allowedIps)) update.allowedIps = allowedIps;
    if (Array.isArray(scopes)) update.scopes = scopes;
    if (typeof name === 'string' && name.trim()) update.name = name.trim();

    const partner = await PartnerClient.findByIdAndUpdate(id, { $set: update }, { new: true });
    if (!partner) return res.status(404).json({ message: 'Partner not found' });

    return res.status(200).json({
      message: 'Partner updated',
      partner: {
        id: partner._id,
        name: partner.name,
        code: partner.code,
        isActive: partner.isActive,
        allowedIps: partner.allowedIps,
        scopes: partner.scopes,
      },
    });
  } catch (error) {
    console.error('[admin partners update] error', error);
    return res.status(500).json({ message: 'Failed to update partner', error: error.message });
  }
});

router.post('/partners/:id/rotate-secret', protect, adminOnly, async (req, res) => {
  try {
    const { id } = req.params;
    const partner = await PartnerClient.findById(id);
    if (!partner) return res.status(404).json({ message: 'Partner not found' });

    const apiSecret = `ps_${crypto.randomBytes(24).toString('hex')}`;
    const webhookSigningSecret = `pwh_${crypto.randomBytes(24).toString('hex')}`;

    partner.apiSecretHash = hashSecret(apiSecret);
    partner.webhookSigningSecret = webhookSigningSecret;
    await partner.save();

    return res.status(200).json({
      message: 'Partner secrets rotated',
      credentials: { apiSecret, webhookSigningSecret },
    });
  } catch (error) {
    console.error('[admin partners rotate] error', error);
    return res.status(500).json({ message: 'Failed to rotate partner secret', error: error.message });
  }
});


// for disable user

router.post("/users/:id/request-disable", protect, adminOnly, async (req, res) => {
  try {
    const { disableReason, disableHours } = req.body;

    if (!disableReason) {
      return res.status(400).json({
        success: false,
        message: "Reason is required"
      });
    }

    if (!disableHours) {
      return res.status(400).json({
        success: false,
        message: "Time period required"
      });
    }

    console.log("user id:", req.params.id);

    const user = await User.findById(req.params.id);

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found"
      });
    }

// Allow only admins (including admin + captain)
if (!req.user.isAdmin) {
  return res.status(403).json({
    success: false,
    message: "Only admins can request disable"
  });
}

    if (user.disableRequest?.status === "pending") {
      return res.status(400).json({
        success: false,
        message: "User request is already pending"
      });
    }

    user.disableRequest = {
      status: "pending",
      reason: disableReason,
      requestedBy: req.user._id,
      requestedAt: new Date(),
      disableHours: disableHours
    };

    await user.save();

    return res.status(200).json({
      success: true,
      message: "Request sent to super admin"
    });

  } catch (err) {
    return res.status(500).json({
      success: false,
      message: err.message || "Server error"
    });
  }
});

router.get("/fetch-suspicious-user", protect, adminOnly, async (req, res) => {
  try {
    const users = await User.find({
      "disableRequest.status": "pending"
    })
      .select("-password")
      .sort({ createdAt: -1 });

    return res.status(200).json({
      success: true,
      message: "Fetched successfully",
      users
    });

  } catch (err) {
    return res.status(500).json({
      success: false,
      message: err.message || "Server error"
    });
  }
});

router.post("/users/:id/approve-disable", protect, superAdminOnly, async (req, res) => {
  try {
    const user = await User.findById(req.params.id);

    if (!user || user.disableRequest?.status !== "pending") {
      return res.status(400).json({ message: "No pending request" });
    }

const now = new Date();

user.isActive = false;
user.disabledAt = now;
user.disableReason = user.disableRequest.reason;

// ✅ IMPORTANT FIX
if (user.disableRequest.disableHours) {
  const until = new Date(now);
  until.setHours(until.getHours() + user.disableRequest.disableHours);
  user.disabledUntil = until;
}

user.disableRequest.status = "approved";

await user.save();

    await user.save();
console.log("Saved user:", {
  isActive: user.isActive,
  disabledAt: user.disabledAt,
  disabledUntil: user.disabledUntil
});
    res.json({
      success: true,
      message: "User disabled successfully",
      disabledAt: user.disabledAt,
      disabledUntil: user.disabledUntil
    });

  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
});

router.post("/users/:id/reject-disable", protect, superAdminOnly, async (req, res) => {
  try {
    const user = await User.findById(req.params.id);

    if (!user || user.disableRequest?.status !== "pending") {
      return res.status(400).json({ message: "No pending request" });
    }

    // ❌ Reject request
    user.disableRequest.status = "rejected";

    await user.save();

    res.json({
      success: true,
      message: "Request rejected"
    });

  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
});

router.get("/fetch-captains", protect, superAdminOnly, async (req, res) => {
  try {
    // 🔒 Only Super Admin
    if (!req.user.isSuperAdmin) {
      return res.status(403).json({
        success: false,
        message: "Only super admin allowed"
      });
    }

    const { search } = req.query;

    // 🔍 Base query
    const query = {
      isCaptain: true
    };

    // 🔍 Search filter
    if (search) {
      const regex = new RegExp(search.trim(), "i");

      query.$or = [
        { name: regex },
        { email: regex },
        { phone: regex }
      ];
    }

    const captains = await User.find(query)
      .select("-password")
      .sort({ createdAt: -1 });

    res.json({
      success: true,
      count: captains.length,
      captains
    });

  } catch (err) {
    console.error(err);
    res.status(500).json({
      success: false,
      message: err.message || "Server error"
    });
  }
});

router.get("/fetch-admins",protect, superAdminOnly,  async (req, res) => {
  try {

    if (!req.user.isSuperAdmin) {
      return res.status(403).json({ message: "Only super admin allowed" });
    }

    let { page = 1, limit = 10 } = req.query;

    page = Number(page);
    limit = Number(limit);

    const skip = (page - 1) * limit;

    const [admins, total] = await Promise.all([
      User.find({
        isAdmin: true,
         isSuperAdmin: { $ne: true }
      })
        .select("-password")
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit),

      User.countDocuments({
        isAdmin: true,
        isSuperAdmin: false
      })
    ]);

    res.json({
      success: true,
      admins,
      total,
      page,
      pages: Math.ceil(total / limit)
    });

  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
});



export default router;
