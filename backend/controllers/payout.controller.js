// backend/controllers/payout.controller.js
import * as payoutService from '../services/payout.service.js';
import ExcelJS from 'exceljs';
import { logger } from '../utils/logger.js';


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
      status: req.query.status || null,
      paymentStatus: req.query.paymentStatus || null,
      bookingType: req.query.bookingType || null,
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
    logger.error('getVendorsSummaryReport error:', error);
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
      status: req.query.status || null,
      paymentStatus: req.query.paymentStatus || null,
      bookingType: req.query.bookingType || null,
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
    logger.error('getVendorParkingSpacesSummaryReport error:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to fetch parking spaces summary',
      error: error.message,
    });
  }
};

const cleanParam = (val) => {
  if (!val || val === 'undefined' || val === 'null' || val === '') return null;
  return String(val).trim();
};

/**
 * GET /payout/super-admin/reports/transactions
 * Detailed transaction-level report for Seller & Vendor Reports
 */
export const getTransactionDetailsReport = async (req, res) => {
  try {
    const result = await payoutService.getTransactionDetailsReport({
      vendorId: cleanParam(req.query.vendorId),
      parkingSpaceId: cleanParam(req.query.parkingSpaceId),
      dateFrom: cleanParam(req.query.dateFrom),
      dateTo: cleanParam(req.query.dateTo),
      status: cleanParam(req.query.status),
      paymentStatus: cleanParam(req.query.paymentStatus),
      bookingType: cleanParam(req.query.bookingType),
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
    logger.error('getTransactionDetailsReport error:', error);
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
      vendorId: cleanParam(req.query.vendorId),
      parkingSpaceId: cleanParam(req.query.parkingSpaceId),
      dateFrom: cleanParam(req.query.dateFrom),
      dateTo: cleanParam(req.query.dateTo),
      status: cleanParam(req.query.status),
      paymentStatus: cleanParam(req.query.paymentStatus),
      bookingType: cleanParam(req.query.bookingType),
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

    // Create workbook using exceljs (secure replacement for xlsx)
    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet('Transactions', {
      views: [{ state: 'frozen', xSplit: 0, ySplit: 1 }]
    });

    if (dataRows.length > 0) {
      const colWidths = [20, 24, 20, 15, 15, 25, 20, 12, 15, 12, 14, 14, 15, 15, 14, 10, 12, 12, 14, 16, 15];
      const headers = Object.keys(dataRows[0]);
      worksheet.columns = headers.map((header, idx) => ({
        header,
        key: header,
        width: colWidths[idx] || 15,
      }));
      worksheet.addRows(dataRows);
    }

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="seller-vendor-report-${Date.now()}.xlsx"`);

    const buffer = await workbook.xlsx.writeBuffer();
    res.end(Buffer.from(buffer));
  } catch (error) {
    logger.error('exportTransactionReportExcel error:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to generate Excel report',
      error: error.message,
    });
  }
};
