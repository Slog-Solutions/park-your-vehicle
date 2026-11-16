// backend/routes/admin.js
import express from "express";
import {
  protect,
  adminOnly,
  superAdminOnly,
  adminOrHiredCaptain,
} from "../middlewares/auth.js";
import {
  sendFirebaseNotification,
  saveTokenBasic,
  saveAndroidToken,
  getDebugTokens,
  runSeeder,
  listAllUsers,
  getSystemSettings,
  updateSystemSettings,
  getPaginatedUsers,
  getParkingLocations,
  getDashboardStats,
  updateUserById,
  toggleUserVerification,
  deleteUserById,
  bulkDeleteUsers,
  getPaginatedBookings,
  updateBookingById,
  updateBookingStatus,
  deleteBookingById,
  bulkDeleteBookings,
  searchVehicleByNumber,
  getParkingOccupancy,
  getParkingSpaceOccupancy,
  getPaginatedParkingSpaces,
  updateParkingSpaceById,
  updateParkingSpaceStatus,
  deleteParkingSpaceById,
  bulkDeleteParkingSpaces,
  getAdminDebugInfo,
  createPartnerClient,
  listPartnerClients,
  updatePartnerClient,
  rotatePartnerSecret,
  requestDisableUser,
  fetchSuspiciousUsers,
  approveDisableUser,
  rejectDisableUser,
  fetchCaptains,
  fetchAdmins,
  getRevenueConfigs,
  resolveEffectiveRevenueConfig,
  upsertRevenueConfig,
  deleteRevenueConfig,
  previewRevenueCalculation,
  getRevenueConfigTargets,
  getFinancialAnalyticsAndSettlements,
  recordSellerSettlementPayout,
  getCustomers,
  createCustomer,
  updateCustomer,
  toggleCustomerStatus,
  getCustomerCareUsers,
  createCustomerCareUser,
  updateCustomerCareUser,
  toggleCustomerCareStatus,
} from "../controllers/admin.controller.js";

const router = express.Router();

// === NOTIFICATIONS & DEVICE TOKENS ===
router.post("/firebase", sendFirebaseNotification);
router.post("/save-token-basic", saveTokenBasic);
router.post("/android-basic-save", saveAndroidToken);
router.get("/debug/tokens", getDebugTokens);

// === SEED DATABASE ===
router.post("/seed", protect, superAdminOnly, runSeeder);

// === USER MANAGEMENT & MODERATION ===
router.get("/users", listAllUsers);
router.get("/settings", protect, adminOnly, getSystemSettings);
router.put("/settings", protect, adminOnly, updateSystemSettings);
router.get("/get-users", protect, adminOnly, getPaginatedUsers);
router.get("/locations", protect, adminOnly, getParkingLocations);
router.get("/dashboard-stats", protect, adminOnly, getDashboardStats);
router.put("/users/:id", protect, adminOnly, updateUserById);
router.patch("/users/:id/verify", protect, adminOnly, toggleUserVerification);
router.delete("/users/:id", protect, adminOnly, deleteUserById);
router.post("/users/bulk-delete", protect, adminOnly, bulkDeleteUsers);
router.post("/users/:id/request-disable", protect, adminOnly, requestDisableUser);
router.get("/fetch-suspicious-user", fetchSuspiciousUsers);
router.post("/users/:id/approve-disable", protect, superAdminOnly, approveDisableUser);
router.post("/users/:id/reject-disable", protect, superAdminOnly, rejectDisableUser);

// === CUSTOMER CARE ROLE MANAGEMENT ===
router.get("/customercare", protect, adminOnly, getCustomerCareUsers);
router.post("/customercare", protect, adminOnly, createCustomerCareUser);
router.put("/customercare/:id", protect, adminOnly, updateCustomerCareUser);
router.patch("/customercare/:id/status", protect, adminOnly, toggleCustomerCareStatus);

// Backwards compatibility aliases
router.get("/customers", protect, adminOnly, getCustomers);
router.post("/customers", protect, adminOnly, createCustomer);
router.put("/customers/:id", protect, adminOnly, updateCustomer);
router.patch("/customers/:id/status", protect, adminOnly, toggleCustomerStatus);

// === CAPTAIN & ADMIN LISTINGS ===
router.get("/fetch-captains", protect, superAdminOnly, fetchCaptains);
router.get("/fetch-admins", protect, superAdminOnly, fetchAdmins);

// === BOOKING MANAGEMENT & BULK ACTIONS ===
router.get("/bookings", protect, adminOnly, getPaginatedBookings);
router.put("/bookings/:id", protect, adminOnly, updateBookingById);
router.patch("/bookings/:id/status", protect, adminOnly, updateBookingStatus);
router.delete("/bookings/:id", protect, adminOnly, deleteBookingById);
router.post("/bookings/bulk-delete", protect, adminOnly, bulkDeleteBookings);

// === VEHICLE TRACKING (search by vehicle number, live parking occupancy) ===
router.get("/vehicles/search", protect, adminOnly, searchVehicleByNumber);
router.get("/parking-occupancy", protect, adminOnly, getParkingOccupancy);
router.get("/parking-occupancy/:id", protect, adminOnly, getParkingSpaceOccupancy);

// === PARKING SPACE MANAGEMENT & BULK ACTIONS ===
router.get("/parkingspaces", protect, adminOnly, getPaginatedParkingSpaces);
router.put("/parkingspaces/:id", protect, adminOrHiredCaptain, updateParkingSpaceById);
router.patch("/parkingspaces/:id/status", protect, adminOrHiredCaptain, updateParkingSpaceStatus);
router.delete("/parkingspaces/:id", protect, adminOrHiredCaptain, deleteParkingSpaceById);
router.post("/parkingspaces/bulk-delete", protect, adminOrHiredCaptain, bulkDeleteParkingSpaces);

// === DEBUG OVERVIEW ===
router.get("/debug", protect, adminOnly, getAdminDebugInfo);

// === B2B PARTNER CLIENTS ===
router.post("/partners", protect, adminOnly, createPartnerClient);
router.get("/partners", protect, adminOnly, listPartnerClients);
router.patch("/partners/:id", protect, adminOnly, updatePartnerClient);
router.post("/partners/:id/rotate-secret", protect, adminOnly, rotatePartnerSecret);

// === REVENUE & SETTLEMENT ENGINE CONFIGURATION ===
router.get("/revenue-config", protect, superAdminOnly, getRevenueConfigs);
router.get("/revenue-config/resolve", protect, superAdminOnly, resolveEffectiveRevenueConfig);
router.get("/revenue-config/targets", protect, superAdminOnly, getRevenueConfigTargets);
router.get("/revenue-config/analytics", protect, superAdminOnly, getFinancialAnalyticsAndSettlements);
router.post("/revenue-config/settle-payout", protect, superAdminOnly, recordSellerSettlementPayout);
router.post("/revenue-config", protect, superAdminOnly, upsertRevenueConfig);
router.delete("/revenue-config/:id", protect, superAdminOnly, deleteRevenueConfig);
router.post("/revenue-config/preview", protect, superAdminOnly, previewRevenueCalculation);

export default router;
