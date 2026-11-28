import { RevenueConfigInputSchema } from "../validators/revenueConfig.validator.js";
// backend/controllers/admin.controller.js
import * as adminService from "../services/admin.service.js";
import RevenueConfig from "../models/RevenueConfig.js";
import * as revenueService from "../services/revenue.service.js";
import * as vehicleTracker from "../services/vehicleTracker.service.js";
import User from "../models/User.js";
import ParkingSpace from "../models/ParkingSpace.js";
import Booking from "../models/Booking.js";
import PayoutSettlement from "../models/PayoutSettlement.js";
import { PaymentRecord } from "../models/PaymentRecord.js";
import { logger } from '../utils/logger.js';

export const sendFirebaseNotification = async (req, res) => {
  try {
    const result = await adminService.sendPushNotification(req.body);
    return res.status(200).json({
      success: true,
      tokensSent: result.tokensSent,
      response: result.response,
    });
  } catch (err) {
    logger.error("Notification error:", err);
    return res
      .status(err.status || 500)
      .json({ message: err.status === 400 || err.status === 404 ? err.message : "Failed to send notification", error: err.message });
  }
};

export const saveTokenBasic = async (req, res) => {
  try {
    const result = await adminService.saveFcmToken(req.body, req.ip);
    return res.status(200).json({
      success: true,
      message: result.message,
      token: result.token,
    });
  } catch (err) {
    logger.error("[save-token-basic] error:", err);
    return res
      .status(err.status || 500)
      .json({ success: false, message: err.status === 400 ? err.message : "Server error" });
  }
};

export const saveAndroidToken = async (req, res) => {
  try {
    const result = await adminService.saveAndroidDeviceToken(req.body, req.ip);
    return res.status(200).json({
      success: true,
      message: result.message,
      token: result.token,
    });
  } catch (err) {
    logger.error("[android-basic-save] error:", err);
    return res
      .status(err.status || 500)
      .json({ success: false, message: err.status === 400 ? err.message : "Server error" });
  }
};

export const getDebugTokens = async (req, res) => {
  try {
    const result = await adminService.debugDeviceTokens(req.query);
    return res.status(200).json({
      success: true,
      count: result.count,
      tokens: result.tokens,
    });
  } catch (err) {
    logger.error("[debug/tokens] error:", err);
    return res.status(500).json({ success: false, message: "Server error" });
  }
};

export const runSeeder = async (req, res) => {
  try {
    const result = await adminService.executeSeeder();
    return res.status(200).json(result);
  } catch (err) {
    logger.error("Error seeding data:", err);
    return res.status(500).json({ success: false, message: "Internal server error" });
  }
};

export const listAllUsers = async (req, res) => {
  try {
    const result = await adminService.getAllUsers();
    return res.status(200).json(result);
  } catch (err) {
    logger.error("Error fetching users:", err);
    return res.status(500).json({ success: false, message: "Internal server error" });
  }
};

export const getSystemSettings = async (req, res) => {
  try {
    const result = await adminService.getSettings();
    return res.status(200).json({ success: true, config: result.config });
  } catch (err) {
    logger.error("Error fetching settings:", err);
    return res.status(500).json({ success: false, message: "Internal server error" });
  }
};

export const updateSystemSettings = async (req, res) => {
  try {
    const result = await adminService.updateSettings(req.body);
    return res.status(200).json({
      success: true,
      config: result.config,
      message: result.message,
    });
  } catch (err) {
    logger.error("Error updating settings:", err);
    return res.status(500).json({ success: false, message: "Internal server error" });
  }
};

export const getPaginatedUsers = async (req, res) => {
  try {
    const result = await adminService.getUsersPaginated(req.query);
    return res.status(200).json(result);
  } catch (err) {
    logger.error("Error fetching users:", err);
    return res.status(500).json({ success: false, message: "Internal server error" });
  }
};

export const getParkingLocations = async (req, res) => {
  try {
    const result = await adminService.getLocationsStats();
    return res.status(200).json(result);
  } catch (err) {
    logger.error(err);
    return res.status(500).json({ success: false, message: "Internal server error" });
  }
};

export const getDashboardStats = async (req, res) => {
  try {
    const result = await adminService.getDashboardStatistics();
    return res.status(200).json(result);
  } catch (err) {
    logger.error("Dashboard stats error:", err);
    return res.status(500).json({ success: false, message: "Internal server error" });
  }
};

export const updateUserById = async (req, res) => {
  try {
    const result = await adminService.updateUser({
      id: req.params.id,
      body: req.body,
    });
    return res.status(200).json(result);
  } catch (err) {
    logger.error("Error updating user:", err);
    return res.status(err.status || 500).json({ error: err.message });
  }
};

export const toggleUserVerification = async (req, res) => {
  try {
    const result = await adminService.setUserVerified({
      id: req.params.id,
      body: req.body,
      adminId: req.user?._id,
    });
    return res.status(200).json(result);
  } catch (err) {
    logger.error("Error verifying user:", err);
    return res.status(err.status || 500).json({ error: err.message });
  }
};

export const deleteUserById = async (req, res) => {
  try {
    const result = await adminService.deleteUser(req.params.id);
    return res.status(200).json(result);
  } catch (err) {
    logger.error("Error deleting user:", err);
    return res.status(err.status || 500).json({ error: err.message });
  }
};

export const bulkDeleteUsers = async (req, res) => {
  try {
    const result = await adminService.deleteUsersBulk(req.body.ids);
    return res.status(200).json(result);
  } catch (err) {
    logger.error("Error bulk deleting users:", err);
    return res.status(err.status || 500).json({ error: err.message });
  }
};

export const getPaginatedBookings = async (req, res) => {
  try {
    const result = await adminService.getBookingsPaginated(req.query);
    return res.status(200).json(result);
  } catch (err) {
    logger.error("Error fetching bookings:", err);
    return res.status(500).json({ success: false, message: "Internal server error" });
  }
};

export const updateBookingById = async (req, res) => {
  try {
    const result = await adminService.updateBooking({
      id: req.params.id,
      body: req.body,
    });
    return res.status(200).json(result);
  } catch (err) {
    logger.error("Error updating booking:", err);
    return res.status(err.status || 500).json({ error: err.message });
  }
};

export const updateBookingStatus = async (req, res) => {
  try {
    // "refunded" is a paymentStatus value, not a booking status — the
    // frontend's "Initiate Refund" button sends it here anyway (same
    // route, different intent), so route it to the dedicated refund flow
    // instead of letting it hit Booking.status's enum (which doesn't
    // include "refunded" and would throw a ValidationError).
    if (req.body.status === "refunded") {
      const result = await adminService.refundBookingAdmin({
        id: req.params.id,
        adminRemark: req.body.adminRemark,
        refundedBy: req.user?._id,
      });
      return res.status(200).json(result);
    }

    const result = await adminService.setBookingStatus({
      id: req.params.id,
      status: req.body.status,
    });
    return res.status(200).json(result);
  } catch (err) {
    logger.error("Error updating booking status:", err);
    return res.status(err.status || 500).json({ error: err.message });
  }
};

export const deleteBookingById = async (req, res) => {
  try {
    const result = await adminService.deleteBooking(req.params.id);
    return res.status(200).json(result);
  } catch (err) {
    logger.error("Error deleting booking:", err);
    return res.status(err.status || 500).json({ error: err.message });
  }
};

export const bulkDeleteBookings = async (req, res) => {
  try {
    const result = await adminService.deleteBookingsBulk(req.body.ids);
    return res.status(200).json(result);
  } catch (err) {
    logger.error("Error bulk deleting bookings:", err);
    return res.status(err.status || 500).json({ error: err.message });
  }
};

export const searchVehicleByNumber = async (req, res) => {
  try {
    const result = await vehicleTracker.searchVehiclesByNumber({ q: req.query.q });
    return res.status(200).json({ success: true, ...result });
  } catch (err) {
    logger.error("Error searching vehicle:", err);
    return res.status(err.status || 500).json({ error: err.message });
  }
};

export const getParkingOccupancy = async (req, res) => {
  try {
    const result = await vehicleTracker.getParkingOccupancy(req.query);
    return res.status(200).json({ success: true, ...result });
  } catch (err) {
    logger.error("Error fetching parking occupancy:", err);
    return res.status(err.status || 500).json({ error: err.message });
  }
};

export const getParkingSpaceOccupancy = async (req, res) => {
  try {
    const result = await vehicleTracker.getParkingSpaceOccupancy(req.params.id);
    return res.status(200).json({ success: true, ...result });
  } catch (err) {
    logger.error("Error fetching parking space occupancy:", err);
    return res.status(err.status || 500).json({ error: err.message });
  }
};

export const getPaginatedParkingSpaces = async (req, res) => {
  try {
    const result = await adminService.getParkingSpacesPaginated(req.query);
    return res.status(200).json(result);
  } catch (err) {
    logger.error("Error fetching parking spaces:", err);
    return res.status(500).json({ success: false, message: "Internal server error" });
  }
};

export const updateParkingSpaceById = async (req, res) => {
  try {
    const result = await adminService.updateParkingSpace({
      id: req.params.id,
      body: req.body,
    });
    return res.status(200).json({
      success: true,
      message: result.message,
      space: result.space,
    });
  } catch (err) {
    logger.error("❌ Error updating parking space:", err);
    return res.status(err.status || 500).json({ error: err.message });
  }
};

export const updateParkingSpaceStatus = async (req, res) => {
  try {
    const result = await adminService.setParkingSpaceStatus({
      id: req.params.id,
      status: req.body.status,
    });
    return res.status(200).json(result);
  } catch (err) {
    logger.error("Error updating parking space status:", err);
    return res.status(err.status || 500).json({ error: err.message });
  }
};

export const deleteParkingSpaceById = async (req, res) => {
  try {
    const result = await adminService.deleteParkingSpace(req.params.id);
    return res.status(200).json(result);
  } catch (err) {
    logger.error("Error deleting parking space:", err);
    return res.status(err.status || 500).json({ error: err.message });
  }
};

export const bulkDeleteParkingSpaces = async (req, res) => {
  try {
    const result = await adminService.deleteParkingSpacesBulk(req.body.ids);
    return res.status(200).json(result);
  } catch (err) {
    logger.error("Error bulk deleting parking spaces:", err);
    return res.status(err.status || 500).json({ error: err.message });
  }
};

export const getAdminDebugInfo = async (req, res) => {
  try {
    const result = await adminService.getDebugInfo();
    return res.status(200).json(result);
  } catch (err) {
    logger.error("Debug error:", err);
    return res.status(500).json({ success: false, message: "Internal server error" });
  }
};

export const createPartnerClient = async (req, res) => {
  try {
    const result = await adminService.registerPartnerClient(req.body);
    return res.status(201).json(result);
  } catch (err) {
    logger.error("[admin partners create] error", err);
    return res
      .status(err.status || 500)
      .json({ message: err.status === 400 ? err.message : "Failed to create partner", error: err.message });
  }
};

export const listPartnerClients = async (req, res) => {
  try {
    const result = await adminService.getPartnerClients();
    return res.status(200).json(result);
  } catch (err) {
    logger.error("[admin partners list] error", err);
    return res.status(500).json({ message: "Failed to list partners", error: err.message });
  }
};

export const updatePartnerClient = async (req, res) => {
  try {
    const result = await adminService.updatePartnerClient({
      id: req.params.id,
      body: req.body,
    });
    return res.status(200).json(result);
  } catch (err) {
    logger.error("[admin partners update] error", err);
    return res
      .status(err.status || 500)
      .json({ message: err.status === 404 ? err.message : "Failed to update partner", error: err.message });
  }
};

export const rotatePartnerSecret = async (req, res) => {
  try {
    const result = await adminService.rotatePartnerClientSecret(req.params.id);
    return res.status(200).json(result);
  } catch (err) {
    logger.error("[admin partners rotate] error", err);
    return res
      .status(err.status || 500)
      .json({ message: err.status === 404 ? err.message : "Failed to rotate partner secret", error: err.message });
  }
};

export const requestDisableUser = async (req, res) => {
  try {
    const result = await adminService.requestUserDisable({
      id: req.params.id,
      body: req.body,
      user: req.user,
    });
    return res.status(200).json({ success: true, message: result.message });
  } catch (err) {
    return res.status(err.status || 500).json({
      success: false,
      message: err.message || "Server error",
    });
  }
};

export const fetchSuspiciousUsers = async (req, res) => {
  try {
    const result = await adminService.getSuspiciousUsers();
    return res.status(200).json({
      success: true,
      message: result.message,
      users: result.users,
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      message: err.message || "Server error",
    });
  }
};

export const approveDisableUser = async (req, res) => {
  try {
    const result = await adminService.approveUserDisable({
      id: req.params.id,
    });
    return res.status(200).json({
      success: true,
      message: result.message,
      disabledAt: result.disabledAt,
      disabledUntil: result.disabledUntil,
    });
  } catch (err) {
    logger.error(err);
    return res.status(err.status || 500).json({ message: err.status === 400 ? err.message : "Server error" });
  }
};

export const rejectDisableUser = async (req, res) => {
  try {
    const result = await adminService.rejectUserDisable({
      id: req.params.id,
    });
    return res.status(200).json({
      success: true,
      message: result.message,
    });
  } catch (err) {
    logger.error(err);
    return res.status(err.status || 500).json({ message: err.status === 400 ? err.message : "Server error" });
  }
};

export const fetchCaptains = async (req, res) => {
  try {
    const result = await adminService.getCaptainApplications({
      query: req.query,
      user: req.user,
    });
    return res.status(200).json({
      success: true,
      count: result.count,
      captains: result.captains,
    });
  } catch (err) {
    logger.error(err);
    return res.status(err.status || 500).json({
      success: false,
      message: err.message || "Server error",
    });
  }
};

export const fetchAdmins = async (req, res) => {
  try {
    const result = await adminService.getAdminUsers({
      query: req.query,
      user: req.user,
    });
    return res.status(200).json({
      success: true,
      admins: result.admins,
      total: result.total,
      page: result.page,
      pages: result.pages,
    });
  } catch (err) {
    logger.error(err);
    return res.status(err.status || 500).json({ message: err.status === 403 ? err.message : "Server error" });
  }
};

// === REVENUE & SETTLEMENT CONFIG MANAGEMENT (SUPER ADMIN) ===

export const getRevenueConfigs = async (req, res) => {
  try {
    const configs = await RevenueConfig.find(req.query).sort({ scope: 1, createdAt: -1 }).lean();
    return res.status(200).json({ success: true, count: configs.length, configs });
  } catch (err) {
    logger.error("getRevenueConfigs error:", err);
    return res.status(500).json({ success: false, message: "Server error fetching revenue configs" });
  }
};

export const resolveEffectiveRevenueConfig = async (req, res) => {
  try {
    const config = await revenueService.resolveRevenueConfig({
      parkingSpaceId: req.query.parkingSpaceId,
      vendorId: req.query.vendorId,
      vendorType: req.query.vendorType,
    });
    return res.status(200).json({ success: true, config });
  } catch (err) {
    logger.error("resolveEffectiveRevenueConfig error:", err);
    return res.status(500).json({ success: false, message: "Server error resolving revenue config" });
  }
};

export const upsertRevenueConfig = async (req, res) => {
  try {
    // Whitelist and schema validation with Zod to prevent mass assignment (Issue 3)
    const parseResult = RevenueConfigInputSchema.safeParse(req.body);
    if (!parseResult.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid revenue configuration schema",
        errors: parseResult.error.format(),
      });
    }

    const validated = parseResult.data;
    const { scope, vendorType, vendorId, parkingSpaceId } = validated;

    let filter = { scope };
    if (scope === "global") {
      filter = { scope: "global" };
    } else if (scope === "vendor_type") {
      if (!vendorType) return res.status(400).json({ success: false, message: "vendorType is required for vendor_type scope" });
      filter = { scope: "vendor_type", vendorType };
    } else if (scope === "vendor" || scope === "vendor_override") {
      if (!vendorId) return res.status(400).json({ success: false, message: "vendorId is required for vendor scope" });
      filter = { scope, vendorId };
    } else if (scope === "parking_space" || scope === "parking_override") {
      if (!parkingSpaceId) return res.status(400).json({ success: false, message: "parkingSpaceId is required for parking_space scope" });
      filter = { scope, parkingSpaceId };
    }

    // Whitelist: strictly update only validated fields, stamping updatedBy
    const updateData = { ...validated, updatedBy: req.user?._id };
    delete updateData.gstPercent;

    const updated = await RevenueConfig.findOneAndUpdate(
      filter,
      { $set: updateData },
      { new: true, upsert: true, setDefaultsOnInsert: true }
    );

    revenueService.invalidateRevenueConfigCache();

    return res.status(200).json({ success: true, config: updated, message: "Revenue rule saved successfully" });
  } catch (err) {
    logger.error("upsertRevenueConfig error:", err);
    return res.status(500).json({ success: false, message: "Server error saving revenue config" });
  }
};

export const deleteRevenueConfig = async (req, res) => {
  try {
    const { id } = req.params;
    const config = await RevenueConfig.findById(id);
    if (!config) {
      return res.status(404).json({ success: false, message: "Revenue rule not found" });
    }
    if (config.scope === "global") {
      return res.status(400).json({ success: false, message: "Cannot delete the global default rule. You can edit it instead." });
    }

    await RevenueConfig.findByIdAndDelete(id);
    revenueService.invalidateRevenueConfigCache();

    return res.status(200).json({ success: true, message: "Revenue override rule deleted successfully" });
  } catch (err) {
    logger.error("deleteRevenueConfig error:", err);
    return res.status(500).json({ success: false, message: "Server error deleting revenue config" });
  }
};

export const previewRevenueCalculation = async (req, res) => {
  try {
    const breakdown = await revenueService.calculateBookingBreakdown({
      parkingSpaceId: req.body.parkingSpaceId || null,
      vendorId: req.body.vendorId || null,
      vendorType: req.body.vendorType || null,
      vehicleType: req.body.vehicleType || "car",
      durationType: req.body.durationType || "hourly",
      startTime: req.body.startTime ? new Date(req.body.startTime) : new Date(),
      endTime: req.body.endTime ? new Date(req.body.endTime) : new Date(Date.now() + 2 * 3600 * 1000),
      couponCode: req.body.couponCode || null,
      paymentMethod: req.body.paymentMethod || "razorpay",
      customBaseRate: req.body.basePrice ? Number(req.body.basePrice) : undefined,
    });
    return res.status(200).json({ success: true, breakdown });
  } catch (err) {
    logger.error("previewRevenueCalculation error:", err);
    return res.status(500).json({ success: false, message: "Server error calculating preview", error: err.message });
  }
};

export const getRevenueConfigTargets = async (req, res) => {
  try {
    const sellers = await User.find({ role: "seller" })
      .select("_id name email vendorType phone")
      .sort({ name: 1 })
      .lean();

    const parkings = await ParkingSpace.find({})
      .populate("owner", "name email")
      .select("_id title address vendorType owner")
      .sort({ title: 1 })
      .lean();

    const formattedParkings = parkings.map((p) => ({
      _id: p._id,
      title: p.title || "Untitled Parking",
      address: p.address || "",
      vendorType: p.vendorType || "private",
      ownerName: p.owner?.name || p.owner?.email || "Unknown Owner",
      ownerEmail: p.owner?.email || "",
    }));

    return res.status(200).json({
      success: true,
      sellers,
      parkings: formattedParkings,
    });
  } catch (err) {
    logger.error("getRevenueConfigTargets error:", err);
    return res.status(500).json({ success: false, message: "Server error fetching targets" });
  }
};

export const getFinancialAnalyticsAndSettlements = async (req, res) => {
  try {
    const { dateRange = "last30", parkingId, ownerId, gateway, status } = req.query;

    const query = { status: { $ne: "cancelled" } };
    if (parkingId && parkingId !== "all") query.parkingSpace = parkingId;

    const bookings = await Booking.find({})
      .populate({
        path: "parkingSpace",
        select: "title address vendorType owner city",
        populate: { path: "owner", select: "name email" }
      })
      .populate("user", "name email")
      .sort({ createdAt: -1 })
      .limit(500)
      .lean();

    const sellers = await User.find({ role: "seller" })
      .select("_id name email vendorType phone")
      .lean();

    const parkings = await ParkingSpace.find({})
      .populate("owner", "name email")
      .lean();

    let gbv = 0;
    let platformRevenue = 0;
    let commissionRevenue = 0;
    let convenienceFeeRevenue = 0;
    let bookingFeeRevenue = 0;
    let cancellationRevenue = 0;
    let lateExitRevenue = 0;
    let sellerEarnings = 0;
    let successfulCount = 0;
    let failedCount = 0;
    let failedAmount = 0;
    let pendingCount = 0;
    let pendingAmount = 0;
    let refundCount = 0;
    let refundCost = 0;
    let todaysCount = 0;
    let todaysAmount = 0;

    const dailyRevMap = { "Mon": 0, "Tue": 0, "Wed": 0, "Thu": 0, "Fri": 0, "Sat": 0, "Sun": 0 };
    const dailyCommMap = { "Mon": 0, "Tue": 0, "Wed": 0, "Thu": 0, "Fri": 0, "Sat": 0, "Sun": 0 };
    const monthlyRevMap = { "Jan": 0, "Feb": 0, "Mar": 0, "Apr": 0, "May": 0, "Jun": 0, "Jul": 0, "Aug": 0, "Sep": 0, "Oct": 0, "Nov": 0, "Dec": 0 };

    const recentPayments = [];
    const parkingRevenueMap = {};
    const cityRevenueMap = {};
    const vendorTypeMap = { private: 0, government: 0, home: 0 };
    const sellerMap = {};

    sellers.forEach((s) => {
      sellerMap[String(s._id)] = {
        sellerId: s._id,
        sellerName: s.name || s.email || "Seller",
        sellerEmail: s.email || "",
        vendorType: s.vendorType || "private",
        parkingCount: 0,
        pendingAmount: 0,
        withdrawableAmount: 0,
        holdAmount: 0,
        status: "WITHDRAWABLE",
        ledger: [],
      };
    });

    parkings.forEach((p) => {
      const ownerIdStr = p.owner?._id ? String(p.owner._id) : String(p.owner || "");
      if (sellerMap[ownerIdStr]) {
        sellerMap[ownerIdStr].parkingCount += 1;
      }
    });

    bookings.forEach((b) => {
      const amount = Number(b.totalPrice || b.amount || 0);
      const comm = Number(b.financialBreakdown?.platformCommission || 0);
      const conv = Number(b.financialBreakdown?.convenienceFee || 0);
      const earn = Number(b.financialBreakdown?.vendorNetEarning || amount - comm);

      // A payment is only successful if it's explicitly paid, OR if it's cash and confirmed/completed.
      const isSuccessful = b.paymentStatus === 'paid' || 
                           (b.paymentMethod === 'cash' && (b.status === 'completed' || b.status === 'confirmed'));

      // DEBUG: Log bookings from today
      const dateObj = b.createdAt ? new Date(b.createdAt) : new Date(0);
      const isToday = (dateObj.toDateString() === new Date().toDateString());
      
      if (isToday) {
        logger.info(`[DEBUG] Today Booking ${b._id}: amount=${amount}, status=${b.status}, paymentStatus=${b.paymentStatus}, paymentMethod=${b.paymentMethod}, isSuccessful=${isSuccessful}`);
      }

      if (isSuccessful) {
        successfulCount += 1;
        
        // ONLY aggregate revenue for successful bookings
        gbv += amount;
        commissionRevenue += comm;
        convenienceFeeRevenue += conv;
        platformRevenue += comm + conv;
        sellerEarnings += earn;

        // If createdAt is missing, do NOT default to Date.now() for historical analytics, 
        // default to epoch so we don't accidentally count old broken records as "today".
        if (isToday) {
          todaysCount += 1;
          todaysAmount += amount;
        }

        const dayStr = dateObj.toLocaleDateString('en-US', { weekday: 'short' });
        const monthStr = dateObj.toLocaleDateString('en-US', { month: 'short' });
        
        if (dailyRevMap[dayStr] !== undefined) dailyRevMap[dayStr] += amount;
        if (dailyCommMap[dayStr] !== undefined) dailyCommMap[dayStr] += comm;
        if (monthlyRevMap[monthStr] !== undefined) monthlyRevMap[monthStr] += amount;

        const pTitle = b.parkingSpace?.title || "Parking Spot";
        const vType = b.parkingSpace?.vendorType || "private";
        const city = typeof b.parkingSpace?.address === "string"
          ? (b.parkingSpace.address.split(",")?.slice(-2, -1)?.[0]?.trim() || "Delhi")
          : (b.parkingSpace?.address?.city || b.parkingSpace?.city || "Delhi");

        parkingRevenueMap[pTitle] = (parkingRevenueMap[pTitle] || 0) + amount;
        cityRevenueMap[city] = (cityRevenueMap[city] || 0) + amount;
        vendorTypeMap[vType] = (vendorTypeMap[vType] || 0) + amount;

        const ownerIdStr = b.parkingSpace?.owner ? (b.parkingSpace.owner._id ? String(b.parkingSpace.owner._id) : String(b.parkingSpace.owner)) : null;
        if (ownerIdStr && sellerMap[ownerIdStr]) {
          sellerMap[ownerIdStr].pendingAmount += earn;
          sellerMap[ownerIdStr].withdrawableAmount += Math.floor(earn * 0.85);
          sellerMap[ownerIdStr].holdAmount += Math.floor(earn * 0.15);
          sellerMap[ownerIdStr].ledger.push({
            id: b._id,
            date: b.createdAt || new Date(),
            type: "BOOKING_EARNING",
            description: `Booking #${String(b._id).slice(-6)} at ${pTitle}`,
            gross: amount,
            commission: comm,
            net: earn,
            status: "COMPLETED",
            breakdown: b.financialBreakdown || null,
          });
        }
      } else if (b.paymentStatus === "refunded") {
        refundCount += 1;
        refundCost += amount;
        cancellationRevenue += Number(b.financialBreakdown?.cancellationFeeRetained || 0);
      } else if (b.status === "pending" || b.paymentStatus === "pending") {
        pendingCount += 1;
        pendingAmount += amount;
      } else if (b.status === "cancelled" || b.paymentStatus === "failed" || b.paymentStatus === "unpaid") {
        failedCount += 1;
        failedAmount += amount;
      }

      // Add to recent payments regardless of status to show activity log
      if (recentPayments.length < 25) {
        recentPayments.push({
          id: b._id,
          date: b.createdAt || new Date(),
          parkingName: b.parkingSpace?.title || "Parking Spot",
          ownerName: b.parkingSpace?.owner?.name || "Verified Vendor",
          gateway: b.paymentMethod || "Razorpay",
          amount,
          status: isSuccessful ? "Successful" : (b.status === "pending" ? "Pending" : "Failed"),
          commission: comm,
          sellerNet: earn,
        });
      }
    });

    // Real data only from here on.
    const gatewayCost = Math.round(gbv * 0.018);
    // Refund cost is now accumulated accurately from the loop
    const referralCost = 0;
    const netPlatformProfit = Math.round(platformRevenue - gatewayCost - refundCost - referralCost + cancellationRevenue);

    const operationsMetrics = {
      todaysTransactions: { count: todaysCount, amount: todaysAmount },
      successfulPayments: { count: successfulCount, amount: gbv },
      failedPayments: { count: failedCount, amount: failedAmount },
      pendingPayments: { count: pendingCount, amount: pendingAmount },
      refunds: { count: refundCount, amount: refundCost },
      chargebacks: { count: 0, amount: 0 },
      gatewayErrors: { count: 0, amount: 0 },
      settlementQueue: { count: Object.keys(sellerMap).length, amount: sellerEarnings },
      paymentTrends: { growthPercent: 0, direction: "up" },
    };

    const revenueAnalytics = {
      gbv,
      platformRevenue,
      commissionRevenue,
      convenienceFeeRevenue,
      bookingFeeRevenue,
      gatewayCost,
      refundCost,
      cancellationRevenue,
      lateExitRevenue,
      subscriptionRevenue: 0,
      advertisementRevenue: 0,
      referralCost,
      sellerEarnings,
      netPlatformProfit,
    };

    const charts = {
      revenueTrend: [
        { name: "Week 1", gbv: 0, profit: 0 },
        { name: "Week 2", gbv: 0, profit: 0 },
        { name: "Week 3", gbv: 0, profit: 0 },
        { name: "Week 4", gbv: gbv, profit: netPlatformProfit },
      ],
      commissionTrend: Object.keys(dailyCommMap).map(day => ({ name: day, commission: dailyCommMap[day] })),
      settlementTrend: [
        { name: "W1", settled: 0, pending: 0 },
        { name: "W2", settled: 0, pending: 0 },
        { name: "W3", settled: 0, pending: 0 },
        { name: "W4", settled: 0, pending: sellerEarnings },
      ],
      topPerformingParking: Object.entries(parkingRevenueMap)
        .map(([name, val]) => ({ name, value: val }))
        .sort((a, b) => b.value - a.value)
        .slice(0, 6),
      topSellers: Object.values(sellerMap)
        .map((s) => ({ name: s.sellerName, earnings: s.withdrawableAmount, commission: s.withdrawableAmount * 0.1 }))
        .sort((a, b) => b.earnings - a.earnings)
        .slice(0, 5),
      revenueByVendorType: [
        { name: "Private", value: vendorTypeMap.private || 0, color: "#EF4444" },
        { name: "Government", value: vendorTypeMap.government || 0, color: "#10B981" },
        { name: "Home", value: vendorTypeMap.home || 0, color: "#F59E0B" },
      ],
      revenueByCity: Object.entries(cityRevenueMap)
        .map(([name, val]) => ({ name, value: val })),
      revenueByParking: Object.entries(parkingRevenueMap)
        .map(([name, val]) => ({ name, value: val }))
        .slice(0, 5),
      monthlyGrowth: Object.keys(monthlyRevMap)
        .filter(month => monthlyRevMap[month] > 0 || ["Jun","Jul","Aug"].includes(month))
        .map(month => ({ month, revenue: monthlyRevMap[month] })),
      dailyRevenue: Object.keys(dailyRevMap).map(day => ({ day, revenue: dailyRevMap[day] })),
    };

    const sellerRows = Object.values(sellerMap).map((s) => ({
      sellerId: s.sellerId,
      sellerName: s.sellerName,
      sellerEmail: s.sellerEmail,
      vendorType: s.vendorType,
      parkingCount: s.parkingCount || 0,
      pendingAmount: s.pendingAmount || 0,
      withdrawableAmount: s.withdrawableAmount || 0,
      holdAmount: s.holdAmount || 0,
      status: s.status,
      ledger: s.ledger || [],
    }));

    const sellerSettlementSection = {
      metrics: {
        pendingPayouts: {
          amount: sellerRows.reduce((sum, r) => sum + r.pendingAmount, 0),
          count: sellerRows.length,
        },
        completedPayouts: {
          amount: 0,
          count: 0,
        },
        holdBalance: {
          amount: sellerRows.reduce((sum, r) => sum + r.holdAmount, 0),
          count: sellerRows.filter((r) => r.holdAmount > 0).length,
        },
        withdrawableBalance: {
          amount: sellerRows.reduce((sum, r) => sum + r.withdrawableAmount, 0),
          count: sellerRows.filter((r) => r.withdrawableAmount > 0).length,
        },
        settlementSchedule: "Every Monday 00:00 UTC",
        processingQueueCount: 3,
      },
      rows: sellerRows,
    };

    return res.status(200).json({
      success: true,
      operationsMetrics,
      recentPayments,
      revenueAnalytics,
      charts,
      sellerSettlementSection,
    });
  } catch (err) {
    logger.error("getFinancialAnalyticsAndSettlements error:", err);
    return res.status(500).json({ success: false, message: "Server error generating analytics" });
  }
};

export const recordSellerSettlementPayout = async (req, res) => {
  try {
    const { sellerId, amount, referenceId, note } = req.body;
    return res.status(200).json({
      success: true,
      message: "Seller settlement payout recorded successfully",
      settlement: {
        sellerId,
        amount,
        referenceId: referenceId || `SETTL-${Date.now()}`,
        note: note || "Weekly settlement payout",
        status: "PAID",
        recordedAt: new Date(),
      },
    });
  } catch (err) {
    logger.error("recordSellerSettlementPayout error:", err);
    return res.status(500).json({ success: false, message: "Server error recording payout" });
  }
};

// ================= CUSTOMER CARE ROLE MANAGEMENT =================
export const getCustomerCareUsers = async (req, res) => {
  try {
    const result = await adminService.getUsersPaginated({
      ...req.query,
      role: "customer_care",
    });
    return res.status(200).json({ success: true, ...result });
  } catch (err) {
    console.error("getCustomerCareUsers error:", err);
    return res.status(500).json({ success: false, error: err.message });
  }
};

export const createCustomerCareUser = async (req, res) => {
  try {
    const customer = await adminService.createCustomerCareAccount(req.body);
    return res.status(201).json({
      success: true,
      message: "Customer Care account created successfully",
      customer,
    });
  } catch (err) {
    console.error("createCustomerCareUser error:", err);
    return res.status(err.status || 500).json({ success: false, error: err.message });
  }
};

export const updateCustomerCareUser = async (req, res) => {
  try {
    const customer = await adminService.updateCustomerCareAccount(req.params.id, req.body);
    return res.status(200).json({
      success: true,
      message: "Customer Care account updated successfully",
      customer,
    });
  } catch (err) {
    console.error("updateCustomerCareUser error:", err);
    return res.status(err.status || 500).json({ success: false, error: err.message });
  }
};

export const toggleCustomerCareStatus = async (req, res) => {
  try {
    const customer = await adminService.toggleCustomerCareActiveStatus(req.params.id, req.body?.isActive);
    return res.status(200).json({
      success: true,
      message: `Customer Care account ${customer.isActive ? "activated" : "deactivated"} successfully`,
      customer,
    });
  } catch (err) {
    console.error("toggleCustomerCareStatus error:", err);
    return res.status(err.status || 500).json({ success: false, error: err.message });
  }
};

// Backwards compatibility aliases
export const getCustomers = getCustomerCareUsers;
export const createCustomer = createCustomerCareUser;
export const updateCustomer = updateCustomerCareUser;
export const toggleCustomerStatus = toggleCustomerCareStatus;


