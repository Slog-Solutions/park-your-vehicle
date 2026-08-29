import express from 'express';
import { protect, superAdminOnly } from '../middlewares/auth.js';
import {
  getVendorsSummaryReport,
  getVendorParkingSpacesSummaryReport,
  getTransactionDetailsReport,
  exportTransactionReportExcel,
} from '../controllers/payout.controller.js';
import {
  previewSettlement,
  processSettlement,
  confirmSettlement,
  cancelSettlement,
  listSettlements,
  getSellerBalance,
  setVendorPayoutSchedule,
  exportSettlementBatchExcel,
} from '../controllers/payoutSettlement.controller.js';

const router = express.Router();

// ===== Seller & Vendor Reports (Superadmin) =====
// Level 1: Paginated vendor/seller summary list
router.get('/super-admin/reports/vendors', protect, superAdminOnly, getVendorsSummaryReport);

// Level 2: Per-parking-space summary for a vendor
router.get('/super-admin/reports/vendors/:vendorId/parking-spaces', protect, superAdminOnly, getVendorParkingSpacesSummaryReport);

// Level 3: Detailed transaction-level report
router.get('/super-admin/reports/transactions', protect, superAdminOnly, getTransactionDetailsReport);

// Excel export: same filters as transactions endpoint
router.get('/super-admin/reports/transactions/export', protect, superAdminOnly, exportTransactionReportExcel);

// ===== Payout Settlement (Superadmin) =====
// Booking-level settlement. Payable amount is always read from
// financialBreakdown.vendorNetEarning, never recomputed from a commission
// percentage. See payoutSettlement.service.js's header for the full design.
//
// This replaced an older period-based weekly payout flow (Pay-In —
// getSuperAdminPayInPanel/recordSellerPayout/etc.), which re-derived
// commission from a flat percentage instead of reading each booking's own
// vendorNetEarning, and which is now fully removed: its two write actions
// (Record Payout, Bulk Approve) had already 404'd for a while — they
// called routes that didn't exist — and its read-only panel used the same
// stale-recompute math this system replaced. Confirmed with the user
// before deleting; the seller-side equivalents (getSellerPayoutPanel,
// getSellerBookingsPayouts) were removed alongside it since nothing in
// the frontend called them either, once SellerPayoutPanel.tsx was rebuilt
// around GET /seller/balance below.
router.get('/super-admin/settlements/preview', protect, superAdminOnly, previewSettlement);
router.post('/super-admin/settlements/process', protect, superAdminOnly, processSettlement);
router.post('/super-admin/settlements/:batchId/confirm', protect, superAdminOnly, confirmSettlement);
router.post('/super-admin/settlements/:batchId/cancel', protect, superAdminOnly, cancelSettlement);
router.get('/super-admin/settlements/:batchId/export', protect, superAdminOnly, exportSettlementBatchExcel);
router.get('/super-admin/settlements', protect, superAdminOnly, listSettlements);

// Per-vendor default payout schedule (display + default-window only —
// see User.payoutSettings' own schema comment).
router.put('/super-admin/vendors/:vendorId/payout-schedule', protect, superAdminOnly, setVendorPayoutSchedule);

// ===== Seller balance (minimal — vendor earning only) =====
router.get('/seller/balance', protect, getSellerBalance);

export default router;
