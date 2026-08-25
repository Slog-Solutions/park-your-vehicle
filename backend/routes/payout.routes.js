import express from 'express';
import { protect, superAdminOnly } from '../middlewares/auth.js';
import {
  getSellerPayoutPanel,
  getSellerBookingsPayouts,
  getSuperAdminPayInPanel,
  getSuperAdminSellerPayInDetails,
  previewWeeklySellerPayouts,
  recordSellerPayout,
  recordWeeklySellerPayouts,
  getVendorsSummaryReport,
  getVendorParkingSpacesSummaryReport,
  getTransactionDetailsReport,
  exportTransactionReportExcel,
} from '../controllers/payout.controller.js';

import { validate } from '../middlewares/validation.js';
import {
  getSellerPayoutDetailsSchema,
  recordSellerPayoutSchema,
  previewWeeklyPayoutsSchema,
  recordWeeklyPayoutsSchema
} from '../schemas/payout/index.js';

const router = express.Router();

// Seller pay-out panel: revenue generated from the seller's registered parking spaces,
// weekly received amount, total received amount, and pending amount.
router.get('/seller/panel', protect, getSellerPayoutPanel);
router.get('/seller/bookings-payouts', protect, getSellerBookingsPayouts);

// Super admin pay-in panel: all sellers, their registered parking counts,
// generated revenue, paid-out amounts, and outstanding payable amounts.
router.get('/super-admin/panel', protect, superAdminOnly, getSuperAdminPayInPanel);

// Super admin detail view for one seller's pay-in/payout accounting.
router.get('/super-admin/sellers/:sellerId', protect, superAdminOnly, validate({ params: getSellerPayoutDetailsSchema }), getSuperAdminSellerPayInDetails);

// Super admin records a weekly payout made to a seller.
router.post('/super-admin/payments', protect, superAdminOnly, validate({ body: recordSellerPayoutSchema }), recordSellerPayout);

// Super admin previews seller-wise weekly payout after holding commission.
router.get('/super-admin/weekly-preview', protect, superAdminOnly, validate({ query: previewWeeklyPayoutsSchema }), previewWeeklySellerPayouts);

// Super admin records weekly payouts for all payable sellers in one action.
router.post('/super-admin/weekly-payouts', protect, superAdminOnly, validate({ body: recordWeeklyPayoutsSchema }), recordWeeklySellerPayouts);

// ===== Seller & Vendor Reports (Superadmin) =====
// Level 1: Paginated vendor/seller summary list
router.get('/super-admin/reports/vendors', protect, superAdminOnly, getVendorsSummaryReport);

// Level 2: Per-parking-space summary for a vendor
router.get('/super-admin/reports/vendors/:vendorId/parking-spaces', protect, superAdminOnly, getVendorParkingSpacesSummaryReport);

// Level 3: Detailed transaction-level report
router.get('/super-admin/reports/transactions', protect, superAdminOnly, getTransactionDetailsReport);

// Excel export: same filters as transactions endpoint
router.get('/super-admin/reports/transactions/export', protect, superAdminOnly, exportTransactionReportExcel);

export default router;
