import { escapeRegex } from '../utils/cryptoHelper.js';
// backend/services/payout.service.js
import mongoose from 'mongoose';
import Booking from '../models/Booking.js';
import ParkingSpace from '../models/ParkingSpace.js';
import User from '../models/User.js';
// Shared refund-aware financial expressions — used by every report/ledger
// in this codebase (getVendorsSummaryReport, getVendorParkingSpacesSummaryReport,
// getTransactionDetailsReport here, and the superadmin Payment Operations
// ledger in payment.controller.js) so their refund/commission/earning math
// can't drift out of sync with each other again — see the "Refund
// Correctness" plan and helpers/refundAggregationExpr.helper.js's own
// header for the full history.
import {
  REFUND_AMOUNT_EXPR,
  zeroIfRefunded,
  NET_CUSTOMER_PAID_EXPR,
  PLATFORM_EARNING_EXPR,
  UNSETTLED_BALANCE_EXPR,
  ACTUAL_CUSTOMER_PAID_EXPR,
  paidOnlyField,
  IS_PAID_OR_REFUNDED_EXPR,
} from '../helpers/refundAggregationExpr.helper.js';

const toObjectId = (id) => new mongoose.Types.ObjectId(id);

export const roundMoney = (value) => Number((Number(value || 0)).toFixed(2));


const buildDateMatch = (dateFrom, dateTo) => {
  const dateMatch = {};
  if (dateFrom) {
    const dFrom = new Date(dateFrom);
    dFrom.setUTCHours(0, 0, 0, 0);
    dateMatch.$gte = dFrom;
  }
  if (dateTo) {
    const dTo = new Date(dateTo);
    dTo.setUTCHours(23, 59, 59, 999);
    dateMatch.$lte = dTo;
  }
  return Object.keys(dateMatch).length > 0 ? dateMatch : undefined;
};

/**
 * Get paginated vendor/seller summary list with financial breakdown
 * Used for Level 1 of Seller & Vendor Reports page
 */
export const getVendorsSummaryReport = async ({
  search = '',
  dateFrom,
  dateTo,
  status,
  paymentStatus,
  bookingType,
  page = 1,
  limit = 25,
  sortField = 'totalCustomerPaid',
  sortOrder = 'desc',
}) => {
  const pageNum = Math.max(1, parseInt(page, 10) || 1);
  const limitNum = Math.max(1, Math.min(100, parseInt(limit, 10) || 25));
  const skip = (pageNum - 1) * limitNum;

  // Build date range filter
  const createdAtMatch = buildDateMatch(dateFrom, dateTo);

  // Build aggregation - filter by status, paymentStatus, and bookingType when provided
  const matchStage = {
    providerId: { $ne: null },
    ...(createdAtMatch && { createdAt: createdAtMatch }),
    ...(status && { status }),
    ...(paymentStatus && { paymentStatus }),
    ...(bookingType && { bookingType }),
  };

  const aggregation = [
    { $match: matchStage },
    {
      $group: {
        _id: '$providerId',
        totalCustomerPaid: { $sum: ACTUAL_CUSTOMER_PAID_EXPR },
        totalNetCustomerPaid: { $sum: NET_CUSTOMER_PAID_EXPR },
        totalCommission: { $sum: zeroIfRefunded('$financialBreakdown.platformCommission') },
        totalParkingRevenue: { $sum: paidOnlyField('$financialBreakdown.parkingRevenue', '$priceAfterDiscount') },
        totalConvenienceFee: { $sum: paidOnlyField('$financialBreakdown.convenienceFee', 0) },
        totalHandlingFee: { $sum: paidOnlyField('$financialBreakdown.handlingFee', 0) },
        totalGSTOnPlatform: { $sum: paidOnlyField('$financialBreakdown.gstOnPlatformFees', 0) },
        totalGSTOnParking: { $sum: paidOnlyField('$financialBreakdown.gstOnParkingRevenue', 0) },
        totalGSTOnCommission: { $sum: paidOnlyField('$financialBreakdown.gstOnCommission', 0) },
        totalDiscount: { $sum: paidOnlyField('$financialBreakdown.couponDiscount', 0) },
        totalRefundAmount: { $sum: REFUND_AMOUNT_EXPR },
        totalVendorNetEarning: { $sum: zeroIfRefunded('$financialBreakdown.vendorNetEarning') },
        // What's ACTUALLY still owed to this vendor via Payout Settlement —
        // distinct from totalVendorNetEarning above, which is all-time and
        // includes bookings already claimed/settled.
        totalUnsettledBalance: { $sum: UNSETTLED_BALANCE_EXPR },
        bookingCount: { $sum: 1 },
        paidBookingCount: { $sum: { $cond: [IS_PAID_OR_REFUNDED_EXPR, 1, 0] } },
        cancelledCount: { $sum: { $cond: [{ $eq: ['$status', 'cancelled'] }, 1, 0] } },
        totalCancelledAmount: {
          $sum: {
            $cond: [
              { $eq: ['$status', 'cancelled'] },
              { $ifNull: ['$financialBreakdown.customerPaid', '$totalPrice'] },
              0,
            ],
          },
        },
        parkingSpaces: { $addToSet: '$parkingSpace' },
        firstBookingDate: { $min: '$createdAt' },
        lastBookingDate: { $max: '$createdAt' },
      },
    },
    {
      $lookup: {
        from: User.collection.name,
        localField: '_id',
        foreignField: '_id',
        as: 'vendor',
      },
    },
    { $unwind: { path: '$vendor', preserveNullAndEmptyArrays: true } },
    {
      $match: search ? {
        $or: [
          { 'vendor.name': { $regex: search, $options: 'i' } },
          { 'vendor.email': { $regex: search, $options: 'i' } },
          { 'vendor.phone': { $regex: search, $options: 'i' } },
        ],
      } : {},
    },
    // Use $facet to get rows + totalCount + grandTotals in one round trip
    {
      $facet: {
        rows: [
          {
            $project: {
              _id: '$_id',
              id: '$_id',
              vendorId: '$_id',
              vendorName: { $ifNull: ['$vendor.name', 'Unknown Vendor'] },
              vendorEmail: { $ifNull: ['$vendor.email', ''] },
              vendorPhone: { $ifNull: ['$vendor.phone', ''] },
              bankDetails: { $ifNull: ['$vendor.payoutSettings.bankDetails', {}] },
              accountNumber: { $ifNull: ['$vendor.payoutSettings.bankDetails.accountNumber', ''] },
              ifscCode: { $ifNull: ['$vendor.payoutSettings.bankDetails.ifscCode', ''] },
              accountHolderName: { $ifNull: ['$vendor.payoutSettings.bankDetails.accountHolderName', ''] },
              bankName: { $ifNull: ['$vendor.payoutSettings.bankDetails.bankName', ''] },
              upiId: { $ifNull: ['$vendor.payoutSettings.bankDetails.upiId', ''] },
              payoutScheduleDays: { $ifNull: ['$vendor.payoutSettings.scheduleDays', 7] },
              parkingSpaceCount: { $size: '$parkingSpaces' },
              firstBookingDate: 1,
              lastBookingDate: 1,
              bookingCount: 1,
              paidBookingCount: 1,
              cancelledCount: 1,
              totalCancelledAmount: { $round: ['$totalCancelledAmount', 2] },
              totalCustomerPaid: { $round: ['$totalCustomerPaid', 2] },
              totalNetCustomerPaid: { $round: ['$totalNetCustomerPaid', 2] },
              // "Our earning" — what the platform actually nets, i.e.
              // netCustomerPaid minus whatever the vendor gets.
              totalPlatformEarning: {
                $round: [{ $subtract: ['$totalNetCustomerPaid', '$totalVendorNetEarning'] }, 2],
              },
              totalCommission: { $round: ['$totalCommission', 2] },
              totalParkingRevenue: { $round: ['$totalParkingRevenue', 2] },
              totalConvenienceFee: { $round: ['$totalConvenienceFee', 2] },
              totalHandlingFee: { $round: ['$totalHandlingFee', 2] },
              totalGST: {
                $round: [{
                  $add: ['$totalGSTOnPlatform', '$totalGSTOnParking', '$totalGSTOnCommission'],
                }, 2],
              },
              totalDiscount: { $round: ['$totalDiscount', 2] },
              totalRefundAmount: { $round: ['$totalRefundAmount', 2] },
              totalVendorNetEarning: { $round: ['$totalVendorNetEarning', 2] },
              totalUnsettledBalance: { $round: ['$totalUnsettledBalance', 2] },
            },
          },
          {
            $sort: { [sortField]: sortOrder === 'asc' ? 1 : -1 },
          },
          {
            $skip: skip,
          },
          {
            $limit: limitNum,
          },
        ],
        totalCount: [{ $count: 'count' }],
        grandTotals: [
          {
            $group: {
              _id: null,
              totalCustomerPaid: { $sum: '$totalCustomerPaid' },
              totalNetCustomerPaid: { $sum: '$totalNetCustomerPaid' },
              totalCommission: { $sum: '$totalCommission' },
              totalParkingRevenue: { $sum: '$totalParkingRevenue' },
              totalConvenienceFee: { $sum: '$totalConvenienceFee' },
              totalHandlingFee: { $sum: '$totalHandlingFee' },
              totalGSTOnPlatform: { $sum: '$totalGSTOnPlatform' },
              totalGSTOnParking: { $sum: '$totalGSTOnParking' },
              totalGSTOnCommission: { $sum: '$totalGSTOnCommission' },
              totalDiscount: { $sum: '$totalDiscount' },
              totalRefundAmount: { $sum: '$totalRefundAmount' },
              totalVendorNetEarning: { $sum: '$totalVendorNetEarning' },
              totalUnsettledBalance: { $sum: '$totalUnsettledBalance' },
              bookingCount: { $sum: '$bookingCount' },
              paidBookingCount: { $sum: '$paidBookingCount' },
              cancelledCount: { $sum: '$cancelledCount' },
              totalCancelledAmount: { $sum: '$totalCancelledAmount' },
              vendorCount: { $sum: 1 },
            },
          },
          {
            $project: {
              _id: 0,
              totalCustomerPaid: { $round: ['$totalCustomerPaid', 2] },
              totalNetCustomerPaid: { $round: ['$totalNetCustomerPaid', 2] },
              totalPlatformEarning: {
                $round: [{ $subtract: ['$totalNetCustomerPaid', '$totalVendorNetEarning'] }, 2],
              },
              totalCommission: { $round: ['$totalCommission', 2] },
              totalParkingRevenue: { $round: ['$totalParkingRevenue', 2] },
              totalConvenienceFee: { $round: ['$totalConvenienceFee', 2] },
              totalHandlingFee: { $round: ['$totalHandlingFee', 2] },
              totalGST: {
                $round: [{
                  $add: ['$totalGSTOnPlatform', '$totalGSTOnParking', '$totalGSTOnCommission'],
                }, 2],
              },
              totalDiscount: { $round: ['$totalDiscount', 2] },
              totalRefundAmount: { $round: ['$totalRefundAmount', 2] },
              totalVendorNetEarning: { $round: ['$totalVendorNetEarning', 2] },
              totalUnsettledBalance: { $round: ['$totalUnsettledBalance', 2] },
              bookingCount: 1,
              paidBookingCount: 1,
              cancelledCount: 1,
              totalCancelledAmount: { $round: ['$totalCancelledAmount', 2] },
              vendorCount: 1,
            },
          },
        ],
      },
    },
  ];

  const result = await Booking.aggregate(aggregation);
  const { rows = [], totalCount = [], grandTotals = [] } = result[0] || {};

  return {
    rows,
    totalCount: totalCount[0]?.count || 0,
    totalPages: Math.ceil((totalCount[0]?.count || 0) / limitNum),
    page: pageNum,
    limit: limitNum,
    grandTotals: grandTotals[0] || {},
  };
};

/**
 * Get per-parking-space summary for a specific vendor
 * Used for Level 2 of Seller & Vendor Reports page
 */
export const getVendorParkingSpacesSummaryReport = async ({
  vendorId,
  search = '',
  dateFrom,
  dateTo,
  status,
  paymentStatus,
  bookingType,
  page = 1,
  limit = 25,
  sortField = 'totalCustomerPaid',
  sortOrder = 'desc',
}) => {
  const pageNum = Math.max(1, parseInt(page, 10) || 1);
  const limitNum = Math.max(1, Math.min(100, parseInt(limit, 10) || 25));
  const skip = (pageNum - 1) * limitNum;

  const createdAtMatch = buildDateMatch(dateFrom, dateTo);

  const matchStage = {
    providerId: mongoose.Types.ObjectId.isValid(vendorId)
      ? new mongoose.Types.ObjectId(vendorId)
      : vendorId,
    ...(createdAtMatch && { createdAt: createdAtMatch }),
    ...(status && { status }),
    ...(paymentStatus && { paymentStatus }),
    ...(bookingType && { bookingType }),
  };

  const aggregation = [
    { $match: matchStage },
    {
      $group: {
        _id: '$parkingSpace',
        totalCustomerPaid: { $sum: ACTUAL_CUSTOMER_PAID_EXPR },
        totalNetCustomerPaid: { $sum: NET_CUSTOMER_PAID_EXPR },
        totalCommission: { $sum: zeroIfRefunded('$financialBreakdown.platformCommission') },
        totalParkingRevenue: { $sum: paidOnlyField('$financialBreakdown.parkingRevenue', '$priceAfterDiscount') },
        totalConvenienceFee: { $sum: paidOnlyField('$financialBreakdown.convenienceFee', 0) },
        totalHandlingFee: { $sum: paidOnlyField('$financialBreakdown.handlingFee', 0) },
        totalGSTOnPlatform: { $sum: paidOnlyField('$financialBreakdown.gstOnPlatformFees', 0) },
        totalGSTOnParking: { $sum: paidOnlyField('$financialBreakdown.gstOnParkingRevenue', 0) },
        totalGSTOnCommission: { $sum: paidOnlyField('$financialBreakdown.gstOnCommission', 0) },
        totalDiscount: { $sum: paidOnlyField('$financialBreakdown.couponDiscount', 0) },
        totalRefundAmount: { $sum: REFUND_AMOUNT_EXPR },
        totalVendorNetEarning: { $sum: zeroIfRefunded('$financialBreakdown.vendorNetEarning') },
        bookingCount: { $sum: 1 },
        paidBookingCount: { $sum: { $cond: [IS_PAID_OR_REFUNDED_EXPR, 1, 0] } },
        cancelledCount: { $sum: { $cond: [{ $eq: ['$status', 'cancelled'] }, 1, 0] } },
        totalCancelledAmount: {
          $sum: {
            $cond: [
              { $eq: ['$status', 'cancelled'] },
              { $ifNull: ['$financialBreakdown.customerPaid', '$totalPrice'] },
              0,
            ],
          },
        },
      },
    },
    {
      $lookup: {
        from: ParkingSpace.collection.name,
        localField: '_id',
        foreignField: '_id',
        as: 'parking',
      },
    },
    { $unwind: { path: '$parking', preserveNullAndEmptyArrays: true } },
    {
      $match: search ? {
        $or: [
          { 'parking.title': { $regex: search, $options: 'i' } },
          { 'parking.address.street': { $regex: search, $options: 'i' } },
        ],
      } : {},
    },
    {
      $facet: {
        rows: [
          {
            $project: {
              _id: '$_id',
              id: '$_id',
              parkingSpaceId: '$_id',
              parkingTitle: { $ifNull: ['$parking.title', 'Deleted Parking'] },
              address: { $ifNull: ['$parking.address', {}] },
              bookingCount: 1,
              paidBookingCount: 1,
              cancelledCount: 1,
              totalCancelledAmount: { $round: ['$totalCancelledAmount', 2] },
              totalCustomerPaid: { $round: ['$totalCustomerPaid', 2] },
              totalNetCustomerPaid: { $round: ['$totalNetCustomerPaid', 2] },
              // "Our earning" — what the platform actually nets
              totalPlatformEarning: {
                $round: [{ $subtract: ['$totalNetCustomerPaid', '$totalVendorNetEarning'] }, 2],
              },
              totalCommission: { $round: ['$totalCommission', 2] },
              totalParkingRevenue: { $round: ['$totalParkingRevenue', 2] },
              totalConvenienceFee: { $round: ['$totalConvenienceFee', 2] },
              totalHandlingFee: { $round: ['$totalHandlingFee', 2] },
              totalGST: {
                $round: [{
                  $add: ['$totalGSTOnPlatform', '$totalGSTOnParking', '$totalGSTOnCommission'],
                }, 2],
              },
              totalDiscount: { $round: ['$totalDiscount', 2] },
              totalRefundAmount: { $round: ['$totalRefundAmount', 2] },
              totalVendorNetEarning: { $round: ['$totalVendorNetEarning', 2] },
            },
          },
          {
            $sort: { [sortField]: sortOrder === 'asc' ? 1 : -1 },
          },
          {
            $skip: skip,
          },
          {
            $limit: limitNum,
          },
        ],
        totalCount: [{ $count: 'count' }],
        grandTotals: [
          {
            $group: {
              _id: null,
              totalCustomerPaid: { $sum: '$totalCustomerPaid' },
              totalNetCustomerPaid: { $sum: '$totalNetCustomerPaid' },
              totalCommission: { $sum: '$totalCommission' },
              totalParkingRevenue: { $sum: '$totalParkingRevenue' },
              totalConvenienceFee: { $sum: '$totalConvenienceFee' },
              totalHandlingFee: { $sum: '$totalHandlingFee' },
              totalGSTOnPlatform: { $sum: '$totalGSTOnPlatform' },
              totalGSTOnParking: { $sum: '$totalGSTOnParking' },
              totalGSTOnCommission: { $sum: '$totalGSTOnCommission' },
              totalDiscount: { $sum: '$totalDiscount' },
              totalRefundAmount: { $sum: '$totalRefundAmount' },
              totalVendorNetEarning: { $sum: '$totalVendorNetEarning' },
              bookingCount: { $sum: '$bookingCount' },
              paidBookingCount: { $sum: '$paidBookingCount' },
              cancelledCount: { $sum: '$cancelledCount' },
              totalCancelledAmount: { $sum: '$totalCancelledAmount' },
              parkingCount: { $sum: 1 },
            },
          },
          {
            $project: {
              _id: 0,
              totalCustomerPaid: { $round: ['$totalCustomerPaid', 2] },
              totalNetCustomerPaid: { $round: ['$totalNetCustomerPaid', 2] },
              totalPlatformEarning: {
                $round: [{ $subtract: ['$totalNetCustomerPaid', '$totalVendorNetEarning'] }, 2],
              },
              totalCommission: { $round: ['$totalCommission', 2] },
              totalParkingRevenue: { $round: ['$totalParkingRevenue', 2] },
              totalConvenienceFee: { $round: ['$totalConvenienceFee', 2] },
              totalHandlingFee: { $round: ['$totalHandlingFee', 2] },
              totalGST: {
                $round: [{
                  $add: ['$totalGSTOnPlatform', '$totalGSTOnParking', '$totalGSTOnCommission'],
                }, 2],
              },
              totalDiscount: { $round: ['$totalDiscount', 2] },
              totalRefundAmount: { $round: ['$totalRefundAmount', 2] },
              totalVendorNetEarning: { $round: ['$totalVendorNetEarning', 2] },
              bookingCount: 1,
              paidBookingCount: 1,
              cancelledCount: 1,
              totalCancelledAmount: { $round: ['$totalCancelledAmount', 2] },
              parkingCount: 1,
            },
          },
        ],
      },
    },
  ];

  const result = await Booking.aggregate(aggregation);
  const { rows = [], totalCount = [], grandTotals = [] } = result[0] || {};

  return {
    rows,
    totalCount: totalCount[0]?.count || 0,
    totalPages: Math.ceil((totalCount[0]?.count || 0) / limitNum),
    page: pageNum,
    limit: limitNum,
    grandTotals: grandTotals[0] || {},
  };
};

/**
 * Get detailed transaction-level rows for Seller & Vendor Reports
 * Used for Level 3 of Seller & Vendor Reports page and Excel export
 */
export const getTransactionDetailsReport = async ({
  vendorId = null,
  parkingSpaceId = null,
  dateFrom,
  dateTo,
  status = null,
  paymentStatus = null,
  bookingType = null,
  search = '',
  page = 1,
  limit = 25,
  sortField = 'createdAt',
  sortOrder = 'desc',
  isExport = false,
  maxExportRows = 20000,
}) => {
  const pageNum = Math.max(1, parseInt(page, 10) || 1);
  const limitNum = isExport ? maxExportRows : Math.max(1, Math.min(100, parseInt(limit, 10) || 25));
  const skip = isExport ? 0 : (pageNum - 1) * limitNum;

  const createdAtMatch = buildDateMatch(dateFrom, dateTo);

  // Build match stage - filter by status, paymentStatus, and bookingType when provided
  const matchStage = {
    ...(status ? { status } : {}),
    ...(paymentStatus ? { paymentStatus } : {}),
    ...(bookingType ? { bookingType } : {}),
    ...(createdAtMatch && { createdAt: createdAtMatch }),
  };

  if (parkingSpaceId && parkingSpaceId !== 'undefined' && parkingSpaceId !== 'null') {
    const spaceObjectId = mongoose.Types.ObjectId.isValid(parkingSpaceId)
      ? new mongoose.Types.ObjectId(parkingSpaceId)
      : null;
    matchStage.parkingSpace = spaceObjectId
      ? { $in: [spaceObjectId, String(parkingSpaceId)] }
      : parkingSpaceId;
  } else if (vendorId && vendorId !== 'undefined' && vendorId !== 'null') {
    const vendorObjectId = mongoose.Types.ObjectId.isValid(vendorId)
      ? new mongoose.Types.ObjectId(vendorId)
      : null;
    matchStage.providerId = vendorObjectId
      ? { $in: [vendorObjectId, String(vendorId)] }
      : vendorId;
  }

  // Add search filter if provided
  if (search) {
    const searchTrimmed = String(search).trim();
    if (searchTrimmed) {
      const searchRegex = { $regex: searchTrimmed, $options: 'i' };
      const orConditions = [
        { vehicleNumber: searchRegex },
        { customerName: searchRegex },
        { contactNumber: searchRegex },
        { paymentStatus: searchRegex },
        { status: searchRegex },
      ];
      const cleanId = searchTrimmed.replace(/^#/, '');
      if (mongoose.Types.ObjectId.isValid(cleanId)) {
        orConditions.push({ _id: new mongoose.Types.ObjectId(cleanId) });
      }
      matchStage.$or = orConditions;
    }
  }

  const aggregation = [
    { $match: matchStage },
    {
      $lookup: {
        from: ParkingSpace.collection.name,
        localField: 'parkingSpace',
        foreignField: '_id',
        as: 'parkingData',
      },
    },
    { $unwind: { path: '$parkingData', preserveNullAndEmptyArrays: true } },
    {
      $lookup: {
        from: User.collection.name,
        localField: 'providerId',
        foreignField: '_id',
        as: 'vendorData',
      },
    },
    { $unwind: { path: '$vendorData', preserveNullAndEmptyArrays: true } },
    {
      $lookup: {
        from: User.collection.name,
        localField: 'user',
        foreignField: '_id',
        as: 'buyerData',
      },
    },
    { $unwind: { path: '$buyerData', preserveNullAndEmptyArrays: true } },
    {
      $facet: {
        rows: [
          {
            $project: {
              _id: 1,
              createdAt: {
                $cond: [
                  { $eq: [{ $type: '$createdAt' }, 'date'] },
                  { $dateToString: { format: '%Y-%m-%dT%H:%M:%S.%LZ', date: '$createdAt', timezone: 'UTC' } },
                  '$createdAt'
                ]
              },
              bookingId: '$_id',
              customerName: {
                $cond: [
                  { $eq: ['$bookingType', 'buyer'] },
                  { $ifNull: ['$buyerData.name', '$customerName'] },
                  { $ifNull: ['$customerName', 'Walk-in Customer'] }
                ]
              },
              customerEmail: {
                $cond: [
                  { $eq: ['$bookingType', 'buyer'] },
                  { $ifNull: ['$buyerData.email', ''] },
                  ''
                ]
              },
              vehicleNumber: { $ifNull: ['$vehicleNumber', 'N/A'] },
              contactNumber: { $ifNull: ['$contactNumber', ''] },
              bookingType: { $ifNull: ['$bookingType', 'buyer'] },
              parkingTitle: { $ifNull: ['$parkingData.title', 'Deleted Parking'] },
              vendorName: { $ifNull: ['$vendorData.name', 'Unknown Vendor'] },
              status: 1,
              paymentStatus: 1,
              paymentMethod: 1,
              customerPaid: { $round: [ACTUAL_CUSTOMER_PAID_EXPR, 2] },
              netCustomerPaid: { $round: [NET_CUSTOMER_PAID_EXPR, 2] },
              // "Our earning" on this specific booking — see PLATFORM_EARNING_EXPR.
              platformEarning: { $round: [PLATFORM_EARNING_EXPR, 2] },
              platformCommission: { $round: [zeroIfRefunded('$financialBreakdown.platformCommission'), 2] },
              parkingRevenue: { $round: [paidOnlyField('$financialBreakdown.parkingRevenue', '$priceAfterDiscount'), 2] },
              convenienceFee: { $round: [paidOnlyField('$financialBreakdown.convenienceFee', 0), 2] },
              handlingFee: { $round: [paidOnlyField('$financialBreakdown.handlingFee', 0), 2] },
              gstOnPlatformFees: { $round: [paidOnlyField('$financialBreakdown.gstOnPlatformFees', 0), 2] },
              gstOnParkingRevenue: { $round: [paidOnlyField('$financialBreakdown.gstOnParkingRevenue', 0), 2] },
              gstOnCommission: { $round: [paidOnlyField('$financialBreakdown.gstOnCommission', 0), 2] },
              discountAmount: { $round: [paidOnlyField('$financialBreakdown.discountAmount', 0), 2] },
              couponDiscount: { $round: [paidOnlyField('$financialBreakdown.couponDiscount', 0), 2] },
              refundAmount: { $round: [REFUND_AMOUNT_EXPR, 2] },
              vendorNetEarning: { $round: [zeroIfRefunded('$financialBreakdown.vendorNetEarning'), 2] },
            },
          },
          {
            $sort: { [sortField]: sortOrder === 'asc' ? 1 : -1 },
          },
          {
            $skip: skip,
          },
          {
            $limit: limitNum,
          },
        ],
        totalCount: [{ $count: 'count' }],
        grandTotals: [
          {
            $group: {
              _id: null,
              totalCustomerPaid: { $sum: ACTUAL_CUSTOMER_PAID_EXPR },
              totalNetCustomerPaid: { $sum: NET_CUSTOMER_PAID_EXPR },
              totalCommission: { $sum: zeroIfRefunded('$financialBreakdown.platformCommission') },
              totalParkingRevenue: { $sum: paidOnlyField('$financialBreakdown.parkingRevenue', '$priceAfterDiscount') },
              totalConvenienceFee: { $sum: paidOnlyField('$financialBreakdown.convenienceFee', 0) },
              totalHandlingFee: { $sum: paidOnlyField('$financialBreakdown.handlingFee', 0) },
              totalGSTOnPlatform: { $sum: paidOnlyField('$financialBreakdown.gstOnPlatformFees', 0) },
              totalGSTOnParking: { $sum: paidOnlyField('$financialBreakdown.gstOnParkingRevenue', 0) },
              totalGSTOnCommission: { $sum: paidOnlyField('$financialBreakdown.gstOnCommission', 0) },
              totalDiscount: {
                $sum: {
                  $add: [
                    paidOnlyField('$financialBreakdown.discountAmount', 0),
                    paidOnlyField('$financialBreakdown.couponDiscount', 0),
                  ],
                },
              },
              totalRefund: { $sum: REFUND_AMOUNT_EXPR },
              totalVendorNetEarning: { $sum: zeroIfRefunded('$financialBreakdown.vendorNetEarning') },
              cancelledCount: { $sum: { $cond: [{ $eq: ['$status', 'cancelled'] }, 1, 0] } },
              totalCancelledAmount: {
                $sum: {
                  $cond: [
                    { $eq: ['$status', 'cancelled'] },
                    { $ifNull: ['$financialBreakdown.customerPaid', '$totalPrice'] },
                    0,
                  ],
                },
              },
              transactionCount: { $sum: 1 },
              paidBookingCount: { $sum: { $cond: [IS_PAID_OR_REFUNDED_EXPR, 1, 0] } },
            },
          },
          {
            $project: {
              _id: 0,
              totalCustomerPaid: { $round: ['$totalCustomerPaid', 2] },
              totalNetCustomerPaid: { $round: ['$totalNetCustomerPaid', 2] },
              totalPlatformEarning: {
                $round: [{ $subtract: ['$totalNetCustomerPaid', '$totalVendorNetEarning'] }, 2],
              },
              totalCommission: { $round: ['$totalCommission', 2] },
              totalParkingRevenue: { $round: ['$totalParkingRevenue', 2] },
              totalConvenienceFee: { $round: ['$totalConvenienceFee', 2] },
              totalHandlingFee: { $round: ['$totalHandlingFee', 2] },
              totalGST: {
                $round: [{
                  $add: ['$totalGSTOnPlatform', '$totalGSTOnParking', '$totalGSTOnCommission'],
                }, 2],
              },
              totalDiscount: { $round: ['$totalDiscount', 2] },
              totalRefund: { $round: ['$totalRefund', 2] },
              totalVendorNetEarning: { $round: ['$totalVendorNetEarning', 2] },
              cancelledCount: 1,
              totalCancelledAmount: { $round: ['$totalCancelledAmount', 2] },
              transactionCount: 1,
              paidBookingCount: 1,
            },
          },
        ],
      },
    },
  ];

  // For export, check the row count and cap if needed
  if (isExport) {
    const result = await Booking.aggregate(aggregation);
    const { rows = [], totalCount = [], grandTotals = [] } = result[0] || {};
    const actualCount = totalCount[0]?.count || 0;

    if (actualCount > maxExportRows) {
      return {
        error: `Too many rows (${actualCount}) to export at once. Maximum ${maxExportRows} rows. Please narrow your date range or filters.`,
        rows: [],
        totalCount: 0,
        grandTotals: {},
      };
    }

    return {
      rows,
      totalCount: actualCount,
      grandTotals: grandTotals[0] || {},
    };
  }

  const result = await Booking.aggregate(aggregation);
  const { rows = [], totalCount = [], grandTotals = [] } = result[0] || {};

  return {
    rows,
    totalCount: totalCount[0]?.count || 0,
    totalPages: Math.ceil((totalCount[0]?.count || 0) / limitNum),
    page: pageNum,
    limit: limitNum,
    grandTotals: grandTotals[0] || {},
  };
};

