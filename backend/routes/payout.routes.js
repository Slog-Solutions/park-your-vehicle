import express from 'express';
import { protect, superAdminOnly, blockCustomerCare } from '../middlewares/auth.js';
import {
  getVendorsSummaryReport,
  getVendorParkingSpacesSummaryReport,
  getTransactionDetailsReport,
  exportTransactionReportExcel,
  exportVendorsBankReportCSV,
} from '../controllers/payout.controller.js';
import {
  previewSettlement,
  processSettlement,
  confirmSettlement,
  cancelSettlement,
  listSettlements,
  getSellerBalance,
  getSellerSettlementHistory,
  getSellerSettlementBookings,
  getSellerBankDetails,
  updateSellerBankDetails,
  setVendorPayoutSchedule,
  exportSettlementBatchExcel,
  getSellerPayoutAnalytics,
  getSuperAdminPayoutAnalytics,
} from '../controllers/payoutSettlement.controller.js';

const router = express.Router();
router.use(blockCustomerCare);

// ===== Seller & Vendor Reports (Superadmin) =====
// Level 1: Paginated vendor/seller summary list
router.get('/super-admin/reports/vendors', protect, superAdminOnly, getVendorsSummaryReport);

// Level 2: Per-parking-space summary for a vendor
router.get('/super-admin/reports/vendors/:vendorId/parking-spaces', protect, superAdminOnly, getVendorParkingSpacesSummaryReport);

// Level 3: Detailed transaction-level report
router.get('/super-admin/reports/transactions', protect, superAdminOnly, getTransactionDetailsReport);

// Level 4: Platform-wide Dynamic & Week-wise Payout Analytics
router.get('/super-admin/reports/analytics', protect, superAdminOnly, getSuperAdminPayoutAnalytics);

// Excel export: same filters as transactions endpoint
router.get('/super-admin/reports/transactions/export', protect, superAdminOnly, exportTransactionReportExcel);

// Bank CSV export: vendor bank details and payout amount
router.get('/super-admin/reports/vendors/export-bank-csv', protect, superAdminOnly, exportVendorsBankReportCSV);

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

// Dynamic & Week-wise Payout Analytics (Ola/Uber Driver Partner model)
router.get('/seller/analytics', protect, getSellerPayoutAnalytics);
router.get('/seller/payout-analytics', protect, getSellerPayoutAnalytics);

// Full payout history: one row per past batch (date, amount, how many
// bookings, status). getSellerBalance already includes the last 10 as
// `recentSettlements`; this is the "view all" page behind it.
router.get('/seller/settlements', protect, getSellerSettlementHistory);

// Which individual bookings were paid out in one of THIS vendor's own past
// batches. Ownership is enforced in the service (matches `seller` on the
// PayoutSettlement itself), not just by trusting the batchId in the URL.
router.get('/seller/settlements/:batchId/bookings', protect, getSellerSettlementBookings);

// Vendor's own payout bank/UPI details — self-service, feeds the
// superadmin's settlement Excel export (see exportSettlementBatchExcel).
router.get('/seller/bank-details', protect, getSellerBankDetails);
router.put('/seller/bank-details', protect, updateSellerBankDetails);

export default router;
