// backend/controllers/admin.controller.js
import * as adminService from "../services/admin.service.js";
import RevenueConfig from "../models/RevenueConfig.js";
import * as revenueService from "../services/revenue.service.js";

export const sendFirebaseNotification = async (req, res) => {
  try {
    const result = await adminService.sendPushNotification(req.body);
    return res.status(200).json({
      success: true,
      tokensSent: result.tokensSent,
      response: result.response,
    });
  } catch (err) {
    console.error("Notification error:", err);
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
    console.error("[save-token-basic] error:", err);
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
    console.error("[android-basic-save] error:", err);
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
    console.error("[debug/tokens] error:", err);
    return res.status(500).json({ success: false, message: "Server error" });
  }
};

export const runSeeder = async (req, res) => {
  try {
    const result = await adminService.executeSeeder();
    return res.status(200).json(result);
  } catch (err) {
    console.error("Error seeding data:", err);
    return res.status(500).json({ error: err.message });
  }
};

export const listAllUsers = async (req, res) => {
  try {
    const result = await adminService.getAllUsers();
    return res.status(200).json(result);
  } catch (err) {
    console.error("Error fetching users:", err);
    return res.status(500).json({ error: err.message });
  }
};

export const getSystemSettings = async (req, res) => {
  try {
    const result = await adminService.getSettings();
    return res.status(200).json({ success: true, config: result.config });
  } catch (err) {
    console.error("Error fetching settings:", err);
    return res.status(500).json({ error: err.message });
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
    console.error("Error updating settings:", err);
    return res.status(500).json({ error: err.message });
  }
};

export const getPaginatedUsers = async (req, res) => {
  try {
    const result = await adminService.getUsersPaginated(req.query);
    return res.status(200).json(result);
  } catch (err) {
    console.error("Error fetching users:", err);
    return res.status(500).json({ error: err.message });
  }
};

export const getParkingLocations = async (req, res) => {
  try {
    const result = await adminService.getLocationsStats();
    return res.status(200).json(result);
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: err.message });
  }
};

export const getDashboardStats = async (req, res) => {
  try {
    const result = await adminService.getDashboardStatistics();
    return res.status(200).json(result);
  } catch (err) {
    console.error("Dashboard stats error:", err);
    return res.status(500).json({ error: err.message });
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
    console.error("Error updating user:", err);
    return res.status(err.status || 500).json({ error: err.message });
  }
};

export const toggleUserVerification = async (req, res) => {
  try {
    const result = await adminService.setUserVerified({
      id: req.params.id,
      body: req.body,
    });
    return res.status(200).json(result);
  } catch (err) {
    console.error("Error verifying user:", err);
    return res.status(err.status || 500).json({ error: err.message });
  }
};

export const deleteUserById = async (req, res) => {
  try {
    const result = await adminService.deleteUser(req.params.id);
    return res.status(200).json(result);
  } catch (err) {
    console.error("Error deleting user:", err);
    return res.status(err.status || 500).json({ error: err.message });
  }
};

export const bulkDeleteUsers = async (req, res) => {
  try {
    const result = await adminService.deleteUsersBulk(req.body.ids);
    return res.status(200).json(result);
  } catch (err) {
    console.error("Error bulk deleting users:", err);
    return res.status(err.status || 500).json({ error: err.message });
  }
};

export const getPaginatedBookings = async (req, res) => {
  try {
    const result = await adminService.getBookingsPaginated();
    return res.status(200).json(result);
  } catch (err) {
    console.error("Error fetching bookings:", err);
    return res.status(500).json({ error: err.message });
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
    console.error("Error updating booking:", err);
    return res.status(err.status || 500).json({ error: err.message });
  }
};

export const updateBookingStatus = async (req, res) => {
  try {
    const result = await adminService.setBookingStatus({
      id: req.params.id,
      status: req.body.status,
    });
    return res.status(200).json(result);
  } catch (err) {
    console.error("Error updating booking status:", err);
    return res.status(err.status || 500).json({ error: err.message });
  }
};

export const deleteBookingById = async (req, res) => {
  try {
    const result = await adminService.deleteBooking(req.params.id);
    return res.status(200).json(result);
  } catch (err) {
    console.error("Error deleting booking:", err);
    return res.status(err.status || 500).json({ error: err.message });
  }
};

export const bulkDeleteBookings = async (req, res) => {
  try {
    const result = await adminService.deleteBookingsBulk(req.body.ids);
    return res.status(200).json(result);
  } catch (err) {
    console.error("Error bulk deleting bookings:", err);
    return res.status(err.status || 500).json({ error: err.message });
  }
};

export const getPaginatedParkingSpaces = async (req, res) => {
  try {
    const result = await adminService.getParkingSpacesPaginated();
    return res.status(200).json(result);
  } catch (err) {
    console.error("Error fetching parking spaces:", err);
    return res.status(500).json({ error: err.message });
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
    console.error("❌ Error updating parking space:", err);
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
    console.error("Error updating parking space status:", err);
    return res.status(err.status || 500).json({ error: err.message });
  }
};

export const deleteParkingSpaceById = async (req, res) => {
  try {
    const result = await adminService.deleteParkingSpace(req.params.id);
    return res.status(200).json(result);
  } catch (err) {
    console.error("Error deleting parking space:", err);
    return res.status(err.status || 500).json({ error: err.message });
  }
};

export const bulkDeleteParkingSpaces = async (req, res) => {
  try {
    const result = await adminService.deleteParkingSpacesBulk(req.body.ids);
    return res.status(200).json(result);
  } catch (err) {
    console.error("Error bulk deleting parking spaces:", err);
    return res.status(err.status || 500).json({ error: err.message });
  }
};

export const getAdminDebugInfo = async (req, res) => {
  try {
    const result = await adminService.getDebugInfo();
    return res.status(200).json(result);
  } catch (err) {
    console.error("Debug error:", err);
    return res.status(500).json({ error: err.message });
  }
};

export const createPartnerClient = async (req, res) => {
  try {
    const result = await adminService.registerPartnerClient(req.body);
    return res.status(201).json(result);
  } catch (err) {
    console.error("[admin partners create] error", err);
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
    console.error("[admin partners list] error", err);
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
    console.error("[admin partners update] error", err);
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
    console.error("[admin partners rotate] error", err);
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
    console.error(err);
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
    console.error(err);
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
    console.error(err);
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
    console.error(err);
    return res.status(err.status || 500).json({ message: err.status === 403 ? err.message : "Server error" });
  }
};

// === REVENUE & SETTLEMENT CONFIG MANAGEMENT (SUPER ADMIN) ===

export const getRevenueConfigs = async (req, res) => {
  try {
    const configs = await RevenueConfig.find(req.query).sort({ scope: 1, createdAt: -1 }).lean();
    return res.status(200).json({ success: true, count: configs.length, configs });
  } catch (err) {
    console.error("getRevenueConfigs error:", err);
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
    console.error("resolveEffectiveRevenueConfig error:", err);
    return res.status(500).json({ success: false, message: "Server error resolving revenue config" });
  }
};

export const upsertRevenueConfig = async (req, res) => {
  try {
    const { scope, vendorType, vendorId, parkingSpaceId } = req.body;
    if (!scope) {
      return res.status(400).json({ success: false, message: "Scope is required (global, vendor_type, vendor, parking_space)" });
    }

    let filter = { scope };
    if (scope === "global") {
      filter = { scope: "global" };
    } else if (scope === "vendor_type") {
      if (!vendorType) return res.status(400).json({ success: false, message: "vendorType is required for vendor_type scope" });
      filter = { scope: "vendor_type", vendorType };
    } else if (scope === "vendor") {
      if (!vendorId) return res.status(400).json({ success: false, message: "vendorId is required for vendor scope" });
      filter = { scope: "vendor", vendorId };
    } else if (scope === "parking_space") {
      if (!parkingSpaceId) return res.status(400).json({ success: false, message: "parkingSpaceId is required for parking_space scope" });
      filter = { scope: "parking_space", parkingSpaceId };
    }

    const updated = await RevenueConfig.findOneAndUpdate(
      filter,
      { $set: req.body },
      { new: true, upsert: true, setDefaultsOnInsert: true }
    );

    revenueService.invalidateRevenueConfigCache();

    return res.status(200).json({ success: true, config: updated, message: "Revenue rule saved successfully" });
  } catch (err) {
    console.error("upsertRevenueConfig error:", err);
    return res.status(500).json({ success: false, message: "Server error saving revenue config", error: err.message });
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
    console.error("deleteRevenueConfig error:", err);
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
    console.error("previewRevenueCalculation error:", err);
    return res.status(500).json({ success: false, message: "Server error calculating preview", error: err.message });
  }
};

