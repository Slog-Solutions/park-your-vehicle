// backend/controllers/admin.controller.js
import * as adminService from "../services/admin.service.js";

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
