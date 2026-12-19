import { escapeRegex } from '../utils/cryptoHelper.js';
// backend/services/admin.service.js
import mongoose from "mongoose";
import crypto from "crypto";
import UserToken from "../models/UserToken.js";
import User from "../models/User.js";
import Booking from "../models/Booking.js";
import ParkingSpace from "../models/ParkingSpace.js";
import seeder from "../scripts/seeder.js";
import NotificationService from "./NotificationService.js";
import DeviceToken from '../models/DeviceToken.js';
import PartnerClient from '../models/PartnerClient.js';
import { sendParkStatusMail } from "../config/mail.config.js";
import SystemConfig from "../models/SystemConfig.js";
import axios from "axios";
import { calculateCancellationBreakdown } from "./revenue.service.js";
import { applyRefundToBooking } from "../helpers/applyRefund.helper.js";
import { processCashfreeRefund } from "./refund.service.js";
import { getRedisClient } from "../config/redis.js";
import { clearCachePattern } from "../middlewares/cache.js";
import { logger } from '../utils/logger.js';

const hashSecret = (v) => crypto.createHash('sha256').update(String(v)).digest('hex');

export const sendPushNotification = async (body) => {
  const {
    title,
    body: messageBody,
    userId,
    username,
    fullName,
    email,
    userIds,
    deviceToken,
    allUsers
  } = body || {};

  if (!title || !messageBody) {
    const err = new Error("Missing title or body");
    err.status = 400;
    throw err;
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
    if (!user) {
      const err = new Error("User not found");
      err.status = 404;
      throw err;
    }
    tokens = await getTokensByUserId(user._id);
  } else if (fullName) {
    const user = await User.findOne({ "kycData.fullName": fullName });
    if (!user) {
      const err = new Error("User not found");
      err.status = 404;
      throw err;
    }
    tokens = await getTokensByUserId(user._id);
  } else if (email) {
    const user = await User.findOne({ email });
    if (!user) {
      const err = new Error("User not found");
      err.status = 404;
      throw err;
    }
    tokens = await getTokensByUserId(user._id);
  } else if (Array.isArray(userIds) && userIds.length > 0) {
    const docs = await UserToken.find({ userId: { $in: userIds } }).select("token -_id");
    tokens = docs.map(d => d.token);
  } else {
    const err = new Error("No target specified");
    err.status = 400;
    throw err;
  }

  if (tokens.length === 0) {
    const err = new Error("No tokens found for target");
    err.status = 404;
    throw err;
  }

  let response;
  if (tokens.length === 1) {
    response = await NotificationService.sendToDevice(tokens[0], title, messageBody);
  } else {
    response = await NotificationService.sendToMultiple(tokens, title, messageBody);
  }

  return {
    tokensSent: tokens.length,
    response
  };
};

export const saveFcmToken = async (body, ip) => {
  const { fcmToken, userId, deviceInfo } = body || {};

  logger.info('[save-token-basic] payload:', {
    hasFcmToken: !!fcmToken,
    userId: userId ?? null,
    deviceInfo,
    ip,
    ts: new Date().toISOString(),
  });

  if (!fcmToken) {
    const err = new Error('fcmToken is required');
    err.status = 400;
    throw err;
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

  return {
    message: 'Token saved (basic)',
    token: { id: doc._id, userId: doc.userId ?? null, token: doc.token },
  };
};

export const saveAndroidDeviceToken = async (body, ip) => {
  const { fcmToken, deviceInfo } = body || {};

  logger.info('[android-basic-save] payload:', {
    hasFcmToken: !!fcmToken,
    deviceInfo,
    ip,
    ts: new Date().toISOString(),
  });

  if (!fcmToken) {
    const err = new Error('fcmToken is required');
    err.status = 400;
    throw err;
  }

  const filter = { token: fcmToken };
  const update = {
    $set: { lastSeen: new Date(), deviceInfo: deviceInfo ?? null },
    $setOnInsert: { createdAt: new Date(), userId: null },
  };
  const opts = { upsert: true, new: true, setDefaultsOnInsert: true };

  const doc = await DeviceToken.findOneAndUpdate(filter, update, opts).exec();

  return {
    message: 'Token recorded (android-basic-save)',
    token: { id: doc._id, userId: doc.userId ?? null, token: doc.token },
  };
};

export const debugDeviceTokens = async (query) => {
  const limit = Math.min(parseInt(query.limit || '200', 10), 2000);
  const docs = await DeviceToken.find({}, { userId: 1, token: 1, deviceInfo: 1, lastSeen: 1 })
    .sort({ lastSeen: -1 })
    .limit(limit)
    .lean()
    .exec();
  return { count: docs.length, tokens: docs };
};

export const executeSeeder = async () => {
  logger.info("Seeding started...");
  await seeder();
  return { message: "Seeded Successfully" };
};

export const getAllUsers = async () => {
  const users = await User.find();
  return { users };
};

export const getSettings = async () => {
  let config = await SystemConfig.findOne();
  if (!config) {
    config = await SystemConfig.create({});
  }
  return { config };
};

export const updateSettings = async (body) => {
  const { globalWalkInReservePercent, globalWalkInReserveMinSlots } = body || {};
  let config = await SystemConfig.findOne();
  if (!config) {
    config = new SystemConfig();
  }
  if (globalWalkInReservePercent !== undefined) config.globalWalkInReservePercent = Number(globalWalkInReservePercent);
  if (globalWalkInReserveMinSlots !== undefined) config.globalWalkInReserveMinSlots = Number(globalWalkInReserveMinSlots);
  
  await config.save();
  return { config, message: "Settings updated successfully" };
};

export const getUsersPaginated = async (queryReq) => {
  let {
    isVerified,
    kycStatus,
    isCaptain,
    state,
    city,
    region,
    search,
    role,
    isActive,
    status,
    page = 1,
    limit = 20,
  } = queryReq || {};

  page = Number(page) || 1;
  limit = Number(limit) || 20;

  const query = {};

  if (role) {
    const roleLower = String(role).trim().toLowerCase();
    if (roleLower === "superadmin") {
      query.isSuperAdmin = true;
    } else if (roleLower === "admin") {
      query.isAdmin = true;
      query.isSuperAdmin = { $ne: true };
    } else if (roleLower === "captain") {
      query.isCaptain = true;
      query.isSuperAdmin = { $ne: true };
    } else if (roleLower === "police") {
      query.isPolice = true;
      query.isSuperAdmin = { $ne: true };
    } else if (roleLower === "seller") {
      const sellerSpaceOwners = await ParkingSpace.distinct("owner");
      query.$or = [{ role: "seller" }, { _id: { $in: sellerSpaceOwners } }];
      query.isSuperAdmin = { $ne: true };
    } else if (roleLower === "operator") {
      query.role = "operator";
      query.isSuperAdmin = { $ne: true };
    } else if (roleLower === "buyer") {
      query.role = "buyer";
      query.isSuperAdmin = { $ne: true };
    } else if (roleLower === "user") {
      query.role = { $in: ["buyer", "none"] };
      query.isSuperAdmin = { $ne: true };
    } else {
      query.isSuperAdmin = { $ne: true };
    }
  } else {
    query.isSuperAdmin = { $ne: true };
  }

  if (status) {
    if (status === "active") {
      query.isActive = { $ne: false };
    } else if (status === "disabled") {
      query.isActive = false;
    } else if (status === "pending_disable") {
      query["disableRequest.status"] = "pending";
    }
  }

  if (role) {
    if (role === "customer_care" || role === "customer" || role === "customercare") {
      query.role = { $in: ["customer_care", "customercare", "customer"] };
    } else {
      query.role = role;
    }
  }

  if (isActive !== undefined) {
    query.isActive = isActive === "true" || isActive === true;
  }

  if (isVerified !== undefined) {
    query.isVerified = isVerified === "true";
  }

  if (isCaptain !== undefined) {
    query.isCaptain = isCaptain === "true";
  }

  if (kycStatus) {
    query.kycStatus = kycStatus;
  }

  if (region) {
    query.region = region;
  }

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

  if (search) {
    const searchRegex = new RegExp(escapeRegex(search.trim()), "i");

    query.$or = [
      { name: searchRegex },
      { email: searchRegex },
      { phone: searchRegex },
    ];
  }

  const skip = (page - 1) * limit;

  const [users, total] = await Promise.all([
    User.find(query)
      .select("-password")
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),

    User.countDocuments(query),
  ]);

  const userIds = users.map((u) => u._id);
  const ownedSpaces = userIds.length
    ? await ParkingSpace.find({ owner: { $in: userIds } }, "owner").lean()
    : [];
  const ownerIdSet = new Set(ownedSpaces.map((s) => String(s.owner)));

  const enrichedUsers = users.map((u) => {
    const isOwner = ownerIdSet.has(String(u._id));
    const effectiveRole = (u.role === "seller" || isOwner)
      ? "seller"
      : (u.role && u.role !== "none")
      ? u.role
      : "buyer";

    return {
      ...u,
      isSeller: isOwner || u.role === "seller",
      role: effectiveRole,
    };
  });

  return {
    users: enrichedUsers,
    total,
    page,
    pages: Math.ceil(total / limit),
  };
};

export const getLocationsStats = async () => {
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
        _id: "$state",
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

  logger.info('Locations:', locations);
  return { locations };
};

export const getDashboardStatistics = async () => {
  const now = new Date();
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

  const totalUsers = await User.countDocuments({ isCaptain: false });
  const totalCaptains = await User.countDocuments({ isCaptain: true });
  const verifiedUsers = await User.countDocuments({ isVerified: true });

  const totalBookings = await Booking.countDocuments();
  const activeBookings = await Booking.countDocuments({
    status: { $in: ["confirmed", "pending", "accepted"] },
  });
  const monthlyBookings = await Booking.countDocuments({
    createdAt: { $gte: startOfMonth },
  });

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

  const totalSpaces = await ParkingSpace.countDocuments();
  const occupiedSpaces = await ParkingSpace.countDocuments({
    availableSpots: 0,
  });

  return {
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
  };
};

export const updateUser = async ({ id, body }) => {
  const user = await User.findByIdAndUpdate(id, body, { new: true, runValidators: true });
  if (!user) {
    const err = new Error("User not found");
    err.status = 404;
    throw err;
  }
  return { user };
};

export const setUserVerified = async ({ id, body, adminId }) => {
  const { isVerified, kycStatus } = body || {};
  const updateData = {};
  if (isVerified !== undefined) updateData.isVerified = isVerified;
  if (kycStatus) {
    updateData.kycStatus = kycStatus;
    if (kycStatus === 'approved') {
      updateData.kycApprovedAt = new Date();
      if (adminId) updateData.kycApprovedBy = adminId;
    } else if (kycStatus === 'pending') {
      updateData.kycApprovedAt = null;
      updateData.kycApprovedBy = null;
    }
  }

  const user = await User.findByIdAndUpdate(id, updateData, { new: true, runValidators: true });
  if (!user) {
    const err = new Error("User not found");
    err.status = 404;
    throw err;
  }

  // Clear Redis session cache so any active seller session instantly reflects the new status
  try {
    const redis = getRedisClient();
    if (redis && redis.status === 'ready') {
      await redis.del(`session:user:${id}`);
    }
  } catch (err) {
    logger.warn("Failed to clear user session cache in Redis:", err);
  }

  // When KYC is approved, also approve and activate the seller's parking spaces
  // so they don't remain stuck in "pending" status and get listed live in our parking!
  if (kycStatus === 'approved') {
    await ParkingSpace.updateMany(
      { owner: id, status: { $in: ['pending', 'submitted'] } },
      {
        $set: {
          status: 'submitted',
          isOnline: true,
          approvedAt: new Date(),
          ...(adminId ? { approvedBy: adminId } : {}),
        }
      }
    );
    try {
      await clearCachePattern('*parking*');
    } catch (cacheErr) {
      logger.warn("Failed to clear parking search cache pattern:", cacheErr);
    }
  }

  return { user };
};

export const deleteUser = async (id) => {
  const user = await User.findByIdAndDelete(id);
  if (!user) {
    const err = new Error("User not found");
    err.status = 404;
    throw err;
  }
  return { message: "User deleted successfully" };
};

export const deleteUsersBulk = async (ids) => {
  if (!Array.isArray(ids) || ids.length === 0) {
    const err = new Error("Please provide an array of user IDs");
    err.status = 400;
    throw err;
  }
  const result = await User.deleteMany({ _id: { $in: ids } });
  return { deletedCount: result.deletedCount };
};

export const getBookingsPaginated = async (queryReq = {}) => {
  let {
    page = 1,
    limit = 20,
    status,
    city,
    search,
    paginate,
  } = queryReq;

  // If paginate is explicitly "false", return all bookings without pagination
  if (paginate === "false") {
    const bookings = await Booking.find()
      .populate("user", "name email phone")
      .populate("parkingSpace", "title address location pricePerHour photos images parkingId")
      .sort({ createdAt: -1 })
      .lean();
    return {
      bookings,
      total: bookings.length,
      page: 1,
      pages: 1,
    };
  }

  page = Math.max(1, Number(page) || 1);
  limit = Math.max(1, Math.min(100, Number(limit) || 20));

  const query = {};

  if (status && status !== "all") {
    query.status = status;
  }

  if (city && city !== "all") {
    const matchingSpaces = await ParkingSpace.find({
      "address.city": { $regex: escapeRegex(city.trim()), $options: "i" },
    }).select("_id");
    query.parkingSpace = { $in: matchingSpaces.map((s) => s._id) };
  }

  if (search && search.trim()) {
    const searchRegex = new RegExp(escapeRegex(search.trim()), "i");

    const [matchingUsers, matchingSpaces] = await Promise.all([
      User.find({
        $or: [
          { name: searchRegex },
          { email: searchRegex },
          { phone: searchRegex },
        ],
      }).select("_id"),
      ParkingSpace.find({
        $or: [
          { title: searchRegex },
          { "address.city": searchRegex },
        ],
      }).select("_id"),
    ]);

    const userIds = matchingUsers.map((u) => u._id);
    let spaceIds = matchingSpaces.map((s) => s._id);

    if (query.parkingSpace && query.parkingSpace.$in) {
      spaceIds = spaceIds.filter((id) =>
        query.parkingSpace.$in.some((cid) => String(cid) === String(id))
      );
    }

    const orConditions = [
      { customerName: searchRegex },
      { vehicleNumber: searchRegex },
      { contactNumber: searchRegex },
      { passCode: searchRegex },
    ];

    if (userIds.length > 0) {
      orConditions.push({ user: { $in: userIds } });
    }
    if (spaceIds.length > 0) {
      orConditions.push({ parkingSpace: { $in: spaceIds } });
    }

    query.$or = orConditions;
  }

  const skip = (page - 1) * limit;

  const [bookings, total] = await Promise.all([
    Booking.find(query)
      .populate("user", "name email phone")
      .populate("parkingSpace", "title address location pricePerHour photos images parkingId")
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Booking.countDocuments(query),
  ]);

  return {
    bookings,
    total,
    page,
    pages: Math.ceil(total / limit) || 1,
  };
};

export const updateBooking = async ({ id, body }) => {
  const booking = await Booking.findByIdAndUpdate(id, body, { new: true, runValidators: true });
  if (!booking) {
    const err = new Error("Booking not found");
    err.status = 404;
    throw err;
  }
  return { booking };
};

export const setBookingStatus = async ({ id, status }) => {
  const booking = await Booking.findByIdAndUpdate(id, { status }, { new: true, runValidators: true });
  if (!booking) {
    const err = new Error("Booking not found");
    err.status = 404;
    throw err;
  }
  return { booking };
};

/**
 * Admin-initiated refund ("Initiate Refund" button in the Payment
 * Operations console). This used to be routed through setBookingStatus()
 * above with `status: "refunded"` — but `Booking.status`'s enum doesn't
 * include "refunded" (that's `Booking.paymentStatus`'s enum), so every
 * admin refund attempt threw a Mongoose ValidationError and silently did
 * nothing except crash. It also never called Razorpay, never wrote
 * financialBreakdown, and never zeroed vendor earning — so even a
 * successful call would have left the booking looking fully paid out
 * everywhere in the superadmin reports.
 *
 * A super admin cancelling out from under the customer refunds in full,
 * same as the seller-cancel path — the customer isn't at fault, so the
 * buyer cancellation tiers don't apply (cancelledByRole: 'admin' forces
 * 100% inside calculateCancellationBreakdown).
 */
export const refundBookingAdmin = async ({ id, adminRemark, refundedBy }) => {
  const booking = await Booking.findById(id);
  if (!booking) {
    const err = new Error("Booking not found");
    err.status = 404;
    throw err;
  }
  if (booking.paymentStatus === "refunded" && booking.refund?.status === "processed") {
    const err = new Error("Booking is already refunded and processed at the gateway");
    err.status = 400;
    throw err;
  }

  const cancelBreakdown = await calculateCancellationBreakdown({
    booking,
    cancelledByRole: "admin",
    cancellationTime: new Date(),
    cancelReason: "admin_refund",
  });
  const refundAmount = cancelBreakdown.refundAmount;

  let gatewayRefundId = null;
  let isRefundProcessed = false;
  let refundError = null;
  let gatewayError = null;
  const isOnlineGateway = booking.paymentMethod === "razorpay" || booking.paymentMethod === "cashfree";
  try {
    if (
      booking.paymentMethod === "cashfree" &&
      booking.paymentStatus === "paid" &&
      (booking.cashfreeOrderId || booking.orderId) &&
      refundAmount > 0
    ) {
      const cfOrderId = booking.cashfreeOrderId || booking.orderId;
      const cfRefund = await processCashfreeRefund({
        orderId: cfOrderId,
        refundAmount,
        refundId: `rf_adm_${String(booking._id).slice(-8)}_${Date.now().toString().slice(-6)}`,
        refundNote: adminRemark || "admin_refund",
      });
      gatewayRefundId = cfRefund?.cf_refund_id ? String(cfRefund.cf_refund_id) : null;
      isRefundProcessed = String(cfRefund?.refund_status || "").toUpperCase() === "SUCCESS";
    } else if (
      booking.paymentMethod === "razorpay" &&
      booking.paymentStatus === "paid" &&
      booking.paymentId &&
      refundAmount > 0
    ) {
      const response = await axios.post(
        `https://api.razorpay.com/v1/payments/${booking.paymentId}/refund`,
        { amount: Math.round(refundAmount * 100), speed: "optimum" },
        {
          auth: {
            username: process.env.RAZORPAY_KEY_ID,
            password: process.env.RAZORPAY_KEY_SECRET,
          },
        }
      );
      gatewayRefundId = response.data?.id || null;
      isRefundProcessed = response.data?.status === "processed";
    } else if (isOnlineGateway && booking.paymentStatus !== "paid") {
      gatewayError = "Payment was not captured at gateway (booking status is pending/unpaid). No refund could be executed.";
    }
  } catch (err) {
    refundError = err?.response?.data || err.message;
    gatewayError =
      err?.response?.data?.error?.description ||
      err?.response?.data?.error?.reason ||
      err?.response?.data?.message ||
      err.message ||
      (typeof refundError === "object" ? JSON.stringify(refundError) : String(refundError));
    logger.error(`[Admin Refund] ${booking.paymentMethod} error:`, { refundError, gatewayError });
  }

  const refundStatus = gatewayRefundId
    ? (isRefundProcessed ? "processed" : "pending")
    : (gatewayError
        ? "failed"
        : (refundAmount > 0 ? "pending" : "not_applicable"));

  applyRefundToBooking({
    booking,
    refundAmount,
    refundPercent: cancelBreakdown.refundPercent,
    reason: "admin_refund",
    message: adminRemark || "Administrative refund via Enterprise Console",
    razorpayRefundId: gatewayRefundId,
    status: refundStatus,
    gatewayError: gatewayError || null,
    processedAt: gatewayRefundId ? new Date() : (gatewayError ? new Date() : null),
    refundedBy,
    cancelBreakdown,
  });

  booking.status = "cancelled";
  booking.cancelledAt = booking.cancelledAt || new Date();
  booking.cancelledBy = refundedBy || booking.cancelledBy;
  booking.cancelReason = "admin_refund";

  if (isRefundProcessed) {
    booking.paymentStatus = "refunded";
  } else if (!isOnlineGateway && refundAmount > 0) {
    // Cash/FASTag has no gateway webhook to later confirm the refund —
    // the admin's action here IS the confirmation.
    booking.paymentStatus = "refunded";
  }

  await booking.save();

  return {
    booking,
    refundAmount,
    refundPercent: cancelBreakdown.refundPercent,
    refundStatus,
    gatewayError,
    refundError,
  };
};

export const deleteBooking = async (id) => {
  const booking = await Booking.findByIdAndDelete(id);
  if (!booking) {
    const err = new Error("Booking not found");
    err.status = 404;
    throw err;
  }
  return { message: "Booking deleted successfully" };
};

export const deleteBookingsBulk = async (ids) => {
  if (!Array.isArray(ids) || ids.length === 0) {
    const err = new Error("Please provide an array of booking IDs");
    err.status = 400;
    throw err;
  }
  const result = await Booking.deleteMany({ _id: { $in: ids } });
  return { deletedCount: result.deletedCount };
};

export const getParkingSpacesPaginated = async (queryReq = {}) => {
  let {
    page = 1,
    limit = 20,
    status,
    state,
    city,
    search,
    paginate,
  } = queryReq;

  // If paginate is explicitly "false", return all spaces without pagination
  if (paginate === "false") {
    const spaces = await ParkingSpace.find()
      .populate("owner", "name email")
      .sort({ createdAt: -1 })
      .lean();
    return {
      spaces,
      total: spaces.length,
      page: 1,
      pages: 1,
    };
  }

  page = Math.max(1, Number(page) || 1);
  limit = Math.max(1, Math.min(100, Number(limit) || 20));

  const query = {};

  if (status && status !== "all") {
    query.status = status;
  }

  if (state && state !== "all") {
    query["address.state"] = { $regex: escapeRegex(state.trim()), $options: "i" };
  }

  if (city && city !== "all") {
    query["address.city"] = { $regex: escapeRegex(city.trim()), $options: "i" };
  }

  if (search && search.trim()) {
    const searchRegex = new RegExp(escapeRegex(search.trim()), "i");

    const matchingOwners = await User.find({
      $or: [
        { name: searchRegex },
        { email: searchRegex },
        { phone: searchRegex },
      ],
    }).select("_id");

    const ownerIds = matchingOwners.map((u) => u._id);

    const orConditions = [
      { title: searchRegex },
      { parkingId: searchRegex },
      { "address.street": searchRegex },
      { "address.city": searchRegex },
      { "address.state": searchRegex },
      { "address.zipCode": searchRegex },
    ];

    if (ownerIds.length > 0) {
      orConditions.push({ owner: { $in: ownerIds } });
    }

    query.$or = orConditions;
  }

  const skip = (page - 1) * limit;

  const [spaces, total] = await Promise.all([
    ParkingSpace.find(query)
      .populate("owner", "name email")
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    ParkingSpace.countDocuments(query),
  ]);

  return {
    spaces,
    total,
    page,
    pages: Math.ceil(total / limit) || 1,
  };
};

export const updateParkingSpace = async ({ id, body }) => {
  const updateData = body || {};

  logger.info("🔧 Admin updating parking:", id);
  logger.info("📦 Incoming updateData:", updateData);

  const existingSpace = await ParkingSpace.findById(id).populate("owner");

  if (!existingSpace) {
    logger.info("❌ Parking not found");
    const err = new Error("Parking space not found");
    err.status = 404;
    throw err;
  }

  const oldStatus = existingSpace.status;
  logger.info("📌 Old Status:", oldStatus);

  const space = await ParkingSpace.findByIdAndUpdate(
    id,
    updateData,
    { new: true, runValidators: true }
  ).populate("owner");

  const newStatus = space.status;
  logger.info("📌 New Status:", newStatus);

  if (oldStatus !== newStatus) {
    logger.info("🚀 Status changed → triggering notification + email");

    const owner = space.owner;

    logger.info("👤 Owner:", {
      id: owner._id,
      email: owner.email,
      name: owner.name,
    });

    const tokensDoc = await UserToken.find({ userId: owner._id });
    const tokens = tokensDoc.map(t => t.token);

    logger.info("📱 Tokens found:", tokens.length);

    let title = "";
    let messageBody = "";

    if (newStatus === "submitted") {
      title = " Park Submitted Successfully";
      messageBody = "Your parking is submitted. You can now start parking services.";
    }

    if (newStatus === "approved") {
      title = " Park Approved";
      messageBody = "Your parking is now live and visible to users.";
    }

    if (newStatus === "rejected") {
      title = " Park Rejected";
      messageBody = "Your parking submission was rejected. Please review and update.";
    }

    if (newStatus === "active") {
      title = " Park is Now Active";
      messageBody = "Your parking is now active and users can start booking.";
    }

    if (newStatus === "inactive") {
      title = " Park is Now In-Active";
      messageBody = "Your parking is now in-active.";
    }

    if (tokens.length > 0 && title) {
      try {
        logger.info("📤 Sending push notification...");
        
        const response = await NotificationService.sendToMultiple(
          tokens,
          title,
          messageBody,
          {
            type: "PARK_STATUS_UPDATE",
            parkId: space._id.toString(),
            status: newStatus,
          }
        );

        logger.info("📊 FULL Firebase Response:", JSON.stringify(response, null, 2));

      } catch (err) {
        logger.error("❌ Notification failed:", err.message);
      }
    } else {
      logger.info("⚠️ No tokens or title missing → notification skipped");
    }

    if (title) {
      try {
        logger.info("📧 Sending email to:", owner.email);

        await sendParkStatusMail({
          email: owner.email,
          name: owner.name,
          parkName: space.title,
          status: newStatus,
        });

        logger.info("✅ Email sent successfully");

      } catch (err) {
        logger.error("❌ Email failed:", err.message);
      }
    } else {
      logger.info("⚠️ Email skipped (no title)");
    }

  } else {
    logger.info("ℹ️ Status not changed → no notification/email");
  }

  return {
    message: "Parking space updated successfully",
    space,
  };
};

export const setParkingSpaceStatus = async ({ id, status }) => {
  const space = await ParkingSpace.findByIdAndUpdate(id, { status }, { new: true, runValidators: true });
  if (!space) {
    const err = new Error("Parking space not found");
    err.status = 404;
    throw err;
  }
  return { space };
};

export const deleteParkingSpace = async (id) => {
  const space = await ParkingSpace.findByIdAndDelete(id);
  if (!space) {
    const err = new Error("Parking space not found");
    err.status = 404;
    throw err;
  }
  return { message: "Parking space deleted successfully" };
};

export const deleteParkingSpacesBulk = async (ids) => {
  if (!Array.isArray(ids) || ids.length === 0) {
    const err = new Error("Please provide an array of parking space IDs");
    err.status = 400;
    throw err;
  }
  const result = await ParkingSpace.deleteMany({ _id: { $in: ids } });
  return { deletedCount: result.deletedCount };
};

export const getDebugInfo = async () => {
  const userCount = await User.countDocuments();
  const bookingCount = await Booking.countDocuments();
  const spaceCount = await ParkingSpace.countDocuments();
  return {
    users: userCount,
    bookings: bookingCount,
    parkingSpaces: spaceCount,
    models: {
      User: User.modelName,
      Booking: Booking.modelName,
      ParkingSpace: ParkingSpace.modelName
    }
  };
};

export const registerPartnerClient = async (body) => {
  const { name, code, allowedIps = [], scopes = [] } = body || {};
  if (!name || !code) {
    const err = new Error('name and code are required');
    err.status = 400;
    throw err;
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

  return {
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
  };
};

export const getPartnerClients = async () => {
  const partners = await PartnerClient.find().sort('-createdAt').lean();
  return {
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
  };
};

export const updatePartnerClient = async ({ id, body }) => {
  const { isActive, allowedIps, scopes, name } = body || {};
  const update = {};
  if (typeof isActive === 'boolean') update.isActive = isActive;
  if (Array.isArray(allowedIps)) update.allowedIps = allowedIps;
  if (Array.isArray(scopes)) update.scopes = scopes;
  if (typeof name === 'string' && name.trim()) update.name = name.trim();

  const partner = await PartnerClient.findByIdAndUpdate(id, { $set: update }, { new: true });
  if (!partner) {
    const err = new Error('Partner not found');
    err.status = 404;
    throw err;
  }

  return {
    message: 'Partner updated',
    partner: {
      id: partner._id,
      name: partner.name,
      code: partner.code,
      isActive: partner.isActive,
      allowedIps: partner.allowedIps,
      scopes: partner.scopes,
    },
  };
};

export const rotatePartnerClientSecret = async (id) => {
  const partner = await PartnerClient.findById(id);
  if (!partner) {
    const err = new Error('Partner not found');
    err.status = 404;
    throw err;
  }

  const apiSecret = `ps_${crypto.randomBytes(24).toString('hex')}`;
  const webhookSigningSecret = `pwh_${crypto.randomBytes(24).toString('hex')}`;

  partner.apiSecretHash = hashSecret(apiSecret);
  partner.webhookSigningSecret = webhookSigningSecret;
  await partner.save();

  return {
    message: 'Partner secrets rotated',
    credentials: { apiSecret, webhookSigningSecret },
  };
};

export const requestUserDisable = async ({ id, body, user: reqUser }) => {
  const { disableReason, disableHours } = body || {};

  if (!disableReason) {
    const err = new Error("Reason is required");
    err.status = 400;
    throw err;
  }

  if (!disableHours) {
    const err = new Error("Time period required");
    err.status = 400;
    throw err;
  }

  logger.info("user id:", id);

  const user = await User.findById(id);

  if (!user) {
    const err = new Error("User not found");
    err.status = 404;
    throw err;
  }

  if (!reqUser.isAdmin) {
    const err = new Error("Only admins can request disable");
    err.status = 403;
    throw err;
  }

  if (user.disableRequest?.status === "pending") {
    const err = new Error("User request is already pending");
    err.status = 400;
    throw err;
  }

  user.disableRequest = {
    status: "pending",
    reason: disableReason,
    requestedBy: reqUser._id,
    requestedAt: new Date(),
    disableHours: disableHours
  };

  await user.save();

  return { message: "Request sent to super admin" };
};

export const getSuspiciousUsers = async () => {
  const users = await User.find({
    "disableRequest.status": "pending"
  })
    .select("-password")
    .sort({ createdAt: -1 });

  return {
    message: "Fetched successfully",
    users
  };
};

export const approveUserDisable = async ({ id }) => {
  const user = await User.findById(id);

  if (!user || user.disableRequest?.status !== "pending") {
    const err = new Error("No pending request");
    err.status = 400;
    throw err;
  }

  const now = new Date();

  user.isActive = false;
  user.disabledAt = now;
  user.disableReason = user.disableRequest.reason;

  if (user.disableRequest.disableHours) {
    const until = new Date(now);
    until.setHours(until.getHours() + user.disableRequest.disableHours);
    user.disabledUntil = until;
  }

  user.disableRequest.status = "approved";

  await user.save();
  logger.info("Saved user:", {
    isActive: user.isActive,
    disabledAt: user.disabledAt,
    disabledUntil: user.disabledUntil
  });

  return {
    message: "User disabled successfully",
    disabledAt: user.disabledAt,
    disabledUntil: user.disabledUntil
  };
};

export const rejectUserDisable = async ({ id }) => {
  const user = await User.findById(id);

  if (!user || user.disableRequest?.status !== "pending") {
    const err = new Error("No pending request");
    err.status = 400;
    throw err;
  }

  user.disableRequest.status = "rejected";

  await user.save();

  return { message: "Request rejected" };
};

export const getCaptainApplications = async ({ query, user }) => {
  if (!user.isSuperAdmin) {
    const err = new Error("Only super admin allowed");
    err.status = 403;
    throw err;
  }

  const { search } = query || {};
  const findQuery = {
    isCaptain: true
  };

  if (search) {
    const regex = new RegExp(search.trim(), "i");

    findQuery.$or = [
      { name: regex },
      { email: regex },
      { phone: regex }
    ];
  }

  const captains = await User.find(findQuery)
    .select("-password")
    .sort({ createdAt: -1 });

  return {
    count: captains.length,
    captains
  };
};

export const getAdminUsers = async ({ query, user }) => {
  if (!user.isSuperAdmin) {
    const err = new Error("Only super admin allowed");
    err.status = 403;
    throw err;
  }

  let { page = 1, limit = 10 } = query || {};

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

  return {
    admins,
    total,
    page,
    pages: Math.ceil(total / limit)
  };
};

export const createCustomerCareAccount = async ({ name, email, phone, password }) => {
  if (!name || !email || !password) {
    const error = new Error("Name, email, and password are required");
    error.status = 400;
    throw error;
  }

  const trimmedEmail = email.trim().toLowerCase();
  const existingUser = await User.findOne({
    $or: [
      { email: trimmedEmail },
      ...(phone ? [{ phone: phone.trim() }] : []),
    ],
  });

  if (existingUser) {
    const error = new Error(
      existingUser.email === trimmedEmail
        ? "A user with this email already exists"
        : "A user with this phone number already exists"
    );
    error.status = 400;
    throw error;
  }

  const customerCareUser = new User({
    name: name.trim(),
    email: trimmedEmail,
    phone: phone ? phone.trim() : undefined,
    password,
    role: "customer_care",
    isVerified: true,
    isActive: true,
    termsAccepted: true,
  });

  await customerCareUser.save();

  const userObj = customerCareUser.toObject();
  delete userObj.password;
  return userObj;
};

export const updateCustomerCareAccount = async (id, { name, email, phone }) => {
  const customerCareUser = await User.findOne({ _id: id, role: { $in: ["customer_care", "customercare", "customer"] } });
  if (!customerCareUser) {
    const error = new Error("Customer Care user not found");
    error.status = 404;
    throw error;
  }

  if (name !== undefined && name.trim()) {
    customerCareUser.name = name.trim();
  }
  if (email !== undefined && email.trim().toLowerCase() !== customerCareUser.email) {
    const trimmedEmail = email.trim().toLowerCase();
    const existing = await User.findOne({ email: trimmedEmail, _id: { $ne: id } });
    if (existing) {
      const error = new Error("Email is already in use by another account");
      error.status = 400;
      throw error;
    }
    customerCareUser.email = trimmedEmail;
  }
  if (phone !== undefined) {
    customerCareUser.phone = phone ? phone.trim() : null;
  }

  await customerCareUser.save();
  const userObj = customerCareUser.toObject();
  delete userObj.password;
  return userObj;
};

export const toggleCustomerCareActiveStatus = async (id, isActive) => {
  const customerCareUser = await User.findOne({ _id: id, role: { $in: ["customer_care", "customercare", "customer"] } });
  if (!customerCareUser) {
    const error = new Error("Customer Care user not found");
    error.status = 404;
    throw error;
  }

  const newStatus = typeof isActive === "boolean" ? isActive : !customerCareUser.isActive;
  customerCareUser.isActive = newStatus;
  if (!newStatus) {
    customerCareUser.disabledAt = new Date();
  } else {
    customerCareUser.disabledAt = null;
  }

  await customerCareUser.save();
  const userObj = customerCareUser.toObject();
  delete userObj.password;
  return userObj;
};

// Aliases for backwards compatibility
export const createCustomerAccount = createCustomerCareAccount;
export const updateCustomerAccount = updateCustomerCareAccount;
export const toggleCustomerActiveStatus = toggleCustomerCareActiveStatus;

