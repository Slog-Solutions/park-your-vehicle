// backend/controllers/payout.controller.js
import * as payoutService from '../services/payout.service.js';
import xlsx from 'xlsx';

export const getSellerPayoutPanel = async (req, res) => {
  try {
    const { panel } = await payoutService.getSellerPayoutPanel({
      user: req.user,
      query: req.query,
    });
    return res.status(200).json({ success: true, panel });
  } catch (error) {
    return res.status(error.status || 400).json({ success: false, message: error.message });
  }
};

export const getSuperAdminPayInPanel = async (req, res) => {
  try {
    const result = await payoutService.getSuperAdminPayInPanel({
      query: req.query,
    });
    return res.status(200).json({
      success: true,
      period: result.period,
      totals: result.totals,
      sellers: result.sellers,
    });
  } catch (error) {
    return res.status(error.status || 400).json({ success: false, message: error.message });
  }
};

export const getSuperAdminSellerPayInDetails = async (req, res) => {
  try {
    const { panel } = await payoutService.getSuperAdminSellerPayInDetails({
      sellerId: req.params.sellerId,
      query: req.query,
    });
    return res.status(200).json({ success: true, panel });
  } catch (error) {
    return res.status(error.status || 400).json({ success: false, message: error.message });
  }
};

export const recordSellerPayout = async (req, res) => {
  try {
    const result = await payoutService.recordSellerPayout({
      user: req.user,
      body: req.body,
    });
    return res.status(201).json({
      success: true,
      message: result.message,
      settlement: result.settlement,
      panel: result.panel,
    });
  } catch (error) {
    const status = error.status || 500;
    return res.status(status).json({ success: false, message: error.message });
  }
};

export const previewWeeklySellerPayouts = async (req, res) => {
  try {
    const { preview } = await payoutService.previewWeeklySellerPayouts({
      query: req.query,
    });
    return res.status(200).json({ success: true, preview });
  } catch (error) {
    return res.status(error.status || 400).json({ success: false, message: error.message });
  }
};

export const recordWeeklySellerPayouts = async (req, res) => {
  try {
    const result = await payoutService.recordWeeklySellerPayouts({
      user: req.user,
      body: req.body,
    });
    return res.status(201).json({
      success: true,
      message: result.message,
      batchId: result.batchId,
      settlements: result.settlements,
      preview: result.preview,
    });
  } catch (error) {
    const status = error.status || 500;
    return res.status(status).json({
      success: false,
      message: error.message,
      ...(error.preview ? { preview: error.preview } : {}),
    });
  }
};

export const getSellerBookingsPayouts = async (req, res) => {
  try {
    const { bookings } = await payoutService.getSellerBookingsPayouts({
      user: req.user,
    });
    return res.status(200).json({ success: true, bookings });
  } catch (error) {
    console.error('getSellerBookingsPayouts error:', error);
    return res.status(500).json({
      success: false,
      message: 'Server error',
      error: error.message,
    });
  }
};

/**
 * GET /payout/super-admin/reports/vendors
 * Paginated vendor/seller summary list for Seller & Vendor Reports
 */
export const getVendorsSummaryReport = async (req, res) => {
  try {
    const result = await payoutService.getVendorsSummaryReport({
      search: req.query.search || '',
      dateFrom: req.query.dateFrom,
      dateTo: req.query.dateTo,
      page: req.query.page || 1,
      limit: req.query.limit || 25,
      sortField: req.query.sortField || 'totalCustomerPaid',
      sortOrder: req.query.sortOrder || 'desc',
    });
    return res.status(200).json({
      success: true,
      data: result.rows,
      totalCount: result.totalCount,
      totalPages: result.totalPages,
      page: result.page,
      limit: result.limit,
      grandTotals: result.grandTotals,
    });
  } catch (error) {
    console.error('getVendorsSummaryReport error:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to fetch vendors summary',
      error: error.message,
    });
  }
};

/**
 * GET /payout/super-admin/reports/vendors/:vendorId/parking-spaces
 * Per-parking-space summary for a specific vendor
 */
export const getVendorParkingSpacesSummaryReport = async (req, res) => {
  try {
    const result = await payoutService.getVendorParkingSpacesSummaryReport({
      vendorId: req.params.vendorId,
      search: req.query.search || '',
      dateFrom: req.query.dateFrom,
      dateTo: req.query.dateTo,
      page: req.query.page || 1,
      limit: req.query.limit || 25,
      sortField: req.query.sortField || 'totalCustomerPaid',
      sortOrder: req.query.sortOrder || 'desc',
    });
    return res.status(200).json({
      success: true,
      data: result.rows,
      totalCount: result.totalCount,
      totalPages: result.totalPages,
      page: result.page,
      limit: result.limit,
      grandTotals: result.grandTotals,
    });
  } catch (error) {
    console.error('getVendorParkingSpacesSummaryReport error:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to fetch parking spaces summary',
      error: error.message,
    });
  }
};

/**
 * GET /payout/super-admin/reports/transactions
 * Detailed transaction-level report for Seller & Vendor Reports
 */
export const getTransactionDetailsReport = async (req, res) => {
  try {
    const result = await payoutService.getTransactionDetailsReport({
      vendorId: req.query.vendorId || null,
      parkingSpaceId: req.query.parkingSpaceId || null,
      dateFrom: req.query.dateFrom,
      dateTo: req.query.dateTo,
      status: req.query.status || null,
      paymentStatus: req.query.paymentStatus || null,
      search: req.query.search || '',
      page: req.query.page || 1,
      limit: req.query.limit || 25,
      sortField: req.query.sortField || 'createdAt',
      sortOrder: req.query.sortOrder || 'desc',
      isExport: false,
    });
    return res.status(200).json({
      success: true,
      data: result.rows,
      totalCount: result.totalCount,
      totalPages: result.totalPages,
      page: result.page,
      limit: result.limit,
      grandTotals: result.grandTotals,
    });
  } catch (error) {
    console.error('getTransactionDetailsReport error:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to fetch transactions',
      error: error.message,
    });
  }
};

/**
 * GET /payout/super-admin/reports/transactions/export
 * Export transaction report to Excel
 */
export const exportTransactionReportExcel = async (req, res) => {
  try {
    const result = await payoutService.getTransactionDetailsReport({
      vendorId: req.query.vendorId || null,
      parkingSpaceId: req.query.parkingSpaceId || null,
      dateFrom: req.query.dateFrom,
      dateTo: req.query.dateTo,
      status: req.query.status || null,
      paymentStatus: req.query.paymentStatus || null,
      search: req.query.search || '',
      page: 1,
      limit: 25,
      sortField: req.query.sortField || 'createdAt',
      sortOrder: req.query.sortOrder || 'desc',
      isExport: true,
      maxExportRows: 20000,
    });

    // Check for error (too many rows)
    if (result.error) {
      return res.status(400).json({
        success: false,
        message: result.error,
      });
    }

    const { rows = [], grandTotals = {} } = result;

    // Prepare data for Excel
    const dataRows = rows.map((row) => ({
      'Date & Time': new Date(row.createdAt).toLocaleString('en-IN'),
      'Booking ID': row.bookingId.toString(),
      'Customer': row.customerName,
      'Vehicle No.': row.vehicleNumber,
      'Contact': row.contactNumber,
      'Parking': row.parkingTitle,
      'Vendor': row.vendorName,
      'Status': row.status,
      'Payment Status': row.paymentStatus,
      'Payment Method': row.paymentMethod,
      'Total Paid ₹': row.customerPaid,
      'Commission ₹': row.platformCommission,
      'Parking Revenue ₹': row.parkingRevenue,
      'Convenience Fee ₹': row.convenienceFee,
      'Handling Fee ₹': row.handlingFee,
      'GST ₹': (row.gstOnPlatformFees + row.gstOnParkingRevenue + row.gstOnCommission).toFixed(2),
      'Discount ₹': (row.discountAmount + row.couponDiscount).toFixed(2),
      'Refund ₹': row.refundAmount,
      'Net Collected ₹': row.netCustomerPaid,
      'Platform Earning ₹': row.platformEarning,
      'Vendor Earning ₹': row.vendorNetEarning,
    }));

    // Add totals row if data exists
    if (rows.length > 0) {
      dataRows.push({
        'Booking ID': 'TOTALS',
        'Total Paid ₹': grandTotals.totalCustomerPaid || 0,
        'Commission ₹': grandTotals.totalCommission || 0,
        'Parking Revenue ₹': grandTotals.totalParkingRevenue || 0,
        'Convenience Fee ₹': grandTotals.totalConvenienceFee || 0,
        'Handling Fee ₹': grandTotals.totalHandlingFee || 0,
        'GST ₹': grandTotals.totalGST || 0,
        'Discount ₹': grandTotals.totalDiscount || 0,
        'Refund ₹': grandTotals.totalRefund || 0,
        'Net Collected ₹': grandTotals.totalNetCustomerPaid || 0,
        'Platform Earning ₹': grandTotals.totalPlatformEarning || 0,
        'Vendor Earning ₹': grandTotals.totalVendorNetEarning || 0,
      });
    }

    // Create workbook using xlsx
    const workbook = xlsx.utils.book_new();
    const worksheet = xlsx.utils.json_to_sheet(dataRows);

    // Set column widths — one entry per header above, in order:
    // Date&Time, BookingID, Customer, Vehicle, Contact, Parking, Vendor,
    // Status, PaymentStatus, PaymentMethod, TotalPaid, Commission,
    // ParkingRevenue, ConvenienceFee, HandlingFee, GST, Discount, Refund,
    // NetCollected, PlatformEarning, VendorEarning (21 columns)
    const colWidths = [20, 24, 20, 15, 15, 25, 20, 12, 15, 12, 14, 14, 15, 15, 14, 10, 12, 12, 14, 16, 15];
    worksheet['!cols'] = colWidths.map((w) => ({ wch: w }));

    // Freeze header row
    worksheet['!freeze'] = { xSplit: 0, ySplit: 1 };

    xlsx.utils.book_append_sheet(workbook, worksheet, 'Transactions');

    // Set response headers
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="seller-vendor-report-${Date.now()}.xlsx"`);

    // SheetJS (the 'xlsx' package) has no `type: 'stream'` — its valid `type`
    // values are 'base64' | 'binary' | 'buffer' | 'file' | 'array' | 'string'
    // (see node_modules/xlsx/types/index.d.ts). Passing 'stream' silently
    // failed inside xlsx.write() and the export 500'd every time, since the
    // ExcelJS → xlsx migration. Build an in-memory buffer and send it —
    // export files are capped at 20,000 rows, so buffering is fine.
    const buffer = xlsx.write(workbook, { bookType: 'xlsx', type: 'buffer' });
    res.end(buffer);
  } catch (error) {
    console.error('exportTransactionReportExcel error:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to generate Excel report',
      error: error.message,
    });
  }
};
