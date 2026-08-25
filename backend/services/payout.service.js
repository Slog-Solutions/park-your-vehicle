// backend/services/payout.service.js
import mongoose from 'mongoose';
import crypto from 'crypto';
import Booking from '../models/Booking.js';
import ParkingSpace from '../models/ParkingSpace.js';
import PayoutSettlement from '../models/PayoutSettlement.js';
import User from '../models/User.js';
import { resolveRevenueConfig, applyCommissionRule } from './revenue.service.js';

const toObjectId = (id) => new mongoose.Types.ObjectId(id);

// ── Shared refund-aware financial expressions ──────────────────────
// Used by getVendorsSummaryReport, getVendorParkingSpacesSummaryReport,
// and getTransactionDetailsReport so their refund/commission/earning math
// can't drift out of sync with each other again — see the "Refund
// Correctness" plan. Before this fix, every report summed
// financialBreakdown's stored platformCommission/vendorNetEarning
// verbatim even on refunded bookings (those fields are only zeroed going
// forward by applyRefundToBooking() — this repairs every ALREADY-refunded
// booking at read time, with no data migration needed). And the refund
// read itself had no consistent fallback to the legacy top-level
// `refund.amount` field — L1/L2 had none at all, and L3's looked like it
// had one but could never actually fire (see REFUND_AMOUNT_EXPR below).

// The resolved refund amount for a booking. financialBreakdown.refundAmount
// defaults to 0 (not null) in the schema, so a plain `$ifNull` fallback to
// `refund.amount` can never fire — 0 is a stored *value*, not a "missing
// field" signal to $ifNull. This checks `$gt 0` explicitly instead, so a
// booking refunded only via a path that never wrote financialBreakdown
// (any refund issued before this fix shipped) still reports correctly.
const REFUND_AMOUNT_EXPR = {
  $cond: [
    { $gt: [{ $ifNull: ['$financialBreakdown.refundAmount', 0] }, 0] },
    '$financialBreakdown.refundAmount',
    { $ifNull: ['$refund.amount', 0] },
  ],
};

// True when a booking has any resolved refund amount.
const IS_REFUNDED_EXPR = { $gt: [REFUND_AMOUNT_EXPR, 0] };

// Zero out a financialBreakdown field when the booking is refunded — used
// for platformCommission and vendorNetEarning, which must read as ₹0 on
// any refunded booking regardless of what the stored snapshot says.
const zeroIfRefunded = (fieldPath) => ({
  $cond: [IS_REFUNDED_EXPR, 0, { $ifNull: [fieldPath, 0] }],
});

// customerPaid net of whatever was refunded.
const NET_CUSTOMER_PAID_EXPR = {
  $subtract: [
    { $ifNull: ['$financialBreakdown.customerPaid', '$totalPrice'] },
    REFUND_AMOUNT_EXPR,
  ],
};

// What the PLATFORM actually nets on a booking — "our earning". Derived
// rather than read from a stored field, so it's automatically correct for
// every booking (old and new) without depending on financialBreakdown's
// platformGrossRevenue having been computed/stored consistently:
//   netCustomerPaid − vendorNetEarning(zeroed if refunded)
// On a normal (non-refunded) booking this equals commission + convenience
// fee + handling fee + GST — everything that isn't the vendor's cut of the
// parking price. On a refunded booking, vendorNetEarning is already 0
// (zeroIfRefunded above), so this collapses to netCustomerPaid itself —
// i.e. whatever was retained after the refund is entirely platform's,
// matching the 'zero' vendorEarningOnRefund policy.
const PLATFORM_EARNING_EXPR = {
  $subtract: [NET_CUSTOMER_PAID_EXPR, zeroIfRefunded('$financialBreakdown.vendorNetEarning')],
};

export const startOfWeek = (date = new Date()) => {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  const day = d.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  return d;
};

export const endOfWeek = (date = new Date()) => {
  const end = new Date(startOfWeek(date));
  end.setDate(end.getDate() + 7);
  end.setMilliseconds(end.getMilliseconds() - 1);
  return end;
};

export const parsePeriod = (query = {}) => {
  const periodStart = query.weekStart
    ? new Date(query.weekStart)
    : startOfWeek();
  const periodEnd = query.weekEnd
    ? new Date(query.weekEnd)
    : endOfWeek(periodStart);

  if(
    Number.isNaN(periodStart.getTime()) ||
    Number.isNaN(periodEnd.getTime())
  ) {
    throw new Error('Invalid weekStart or weekEnd');
  }

  periodStart.setHours(0, 0, 0, 0);
  periodEnd.setHours(23, 59, 59, 999);
  return { periodStart, periodEnd };
};

export const parseCommissionPercent = (value) => {
  if (value === undefined || value === null || value === '') return null;
  const percent = Number(value);
  if (!Number.isFinite(percent) || percent < 0 || percent > 100) {
    throw new Error('commissionPercent must be between 0 and 100');
  }
  return percent;
};

export const roundMoney = (value) => Number((Number(value || 0)).toFixed(2));

const revenueMatch = ({ sellerId, periodStart, periodEnd }) => {
  const match = {
    providerId: toObjectId(sellerId),
    status: 'completed',
    paymentStatus: 'paid',
  };

  if(periodStart && periodEnd) {
    match.createdAt = { $gte: periodStart, $lte: periodEnd };
  }

  return match;
};

const sumRevenue = async ({ sellerId, periodStart, periodEnd }) => {
  const result = await Booking.aggregate([
    { $match: revenueMatch({ sellerId, periodStart, periodEnd }) },
    {
      $group: {
        _id: null,
        total: {
          $sum: {
            $ifNull: [
              '$financialBreakdown.parkingRevenue',
              { $ifNull: ['$priceAfterDiscount', { $ifNull: ['$basePrice', '$totalPrice'] }] },
            ],
          },
        },
        bookings: { $sum: 1 },
      },
    },
  ]);

  return {
    total: Number((result[0]?.total || 0).toFixed(2)),
    bookings: result[0]?.bookings || 0,
  };
};

const sumPaidOut = async ({ sellerId, periodStart, periodEnd }) => {
  const match = {
    seller: toObjectId(sellerId),
    status: 'paid',
  };

  if(periodStart && periodEnd) {
    match.paidAt = { $gte: periodStart, $lte: periodEnd };
  }

  const result = await PayoutSettlement.aggregate([
    { $match: match },
    { $group: { _id: null, total: { $sum: '$amount' }, payouts: { $sum: 1 } } },
  ]);

  return {
    total: Number((result[0]?.total || 0).toFixed(2)),
    payouts: result[0]?.payouts || 0,
  };
};

const sumPaidOutForRevenuePeriod = async ({
  sellerId,
  periodStart,
  periodEnd,
}) => {
  const result = await PayoutSettlement.aggregate([
    {
      $match: {
        seller: toObjectId(sellerId),
        status: 'paid',
        periodStart,
        periodEnd,
      },
    },
    { $group: { _id: null, total: { $sum: '$amount' }, payouts: { $sum: 1 } } },
  ]);

  return {
    total: roundMoney(result[0]?.total || 0),
    payouts: result[0]?.payouts || 0,
  };
};

const getWeeklyPayoutPreviewRows = async ({
  periodStart,
  periodEnd,
  commissionPercent,
}) => {
  const revenueRows = await Booking.aggregate([
    {
      $match: {
        status: 'completed',
        paymentStatus: 'paid',
        providerId: { $ne: null },
        createdAt: { $gte: periodStart, $lte: periodEnd },
      },
    },
    {
      $group: {
        _id: '$providerId',
        grossRevenue: {
          $sum: {
            $ifNull: [
              '$financialBreakdown.parkingRevenue',
              { $ifNull: ['$priceAfterDiscount', { $ifNull: ['$basePrice', '$totalPrice'] }] },
            ],
          },
        },
        dynamicCommissionAmount: {
          $sum: {
            $ifNull: [
              '$financialBreakdown.platformCommission',
              0,
            ],
          },
        },
        bookings: { $sum: 1 },
        parkingSpaces: { $addToSet: '$parkingSpace' },
      },
    },
    { $sort: { grossRevenue: -1 } },
  ]);

  const sellerIds = revenueRows.map((row) => row._id);
  const [sellers, alreadyPaidRows] = await Promise.all([
    User.find({ _id: { $in: sellerIds } })
      .select('name email phone')
      .lean(),
    PayoutSettlement.aggregate([
      {
        $match: {
          seller: { $in: sellerIds },
          periodStart,
          periodEnd,
          status: 'paid',
        },
      },
      {
        $group: {
          _id: '$seller',
          totalPaid: { $sum: '$amount' },
          payouts: { $sum: 1 },
        },
      },
    ]),
  ]);

  const sellerMap = new Map(
    sellers.map((seller) => [seller._id.toString(), seller])
  );
  const paidMap = new Map(
    alreadyPaidRows.map((row) => [row._id.toString(), row])
  );

  return revenueRows.map((row) => {
    const sellerId = row._id.toString();
    const grossRevenue = roundMoney(row.grossRevenue);
    let commissionAmount = 0;
    let effectiveCommissionPercent = 0;

    if (typeof commissionPercent === 'number' && !Number.isNaN(commissionPercent)) {
      effectiveCommissionPercent = commissionPercent;
      commissionAmount = roundMoney((grossRevenue * effectiveCommissionPercent) / 100);
    } else {
      commissionAmount = roundMoney(row.dynamicCommissionAmount || 0);
      effectiveCommissionPercent = grossRevenue > 0 ? roundMoney((commissionAmount / grossRevenue) * 100) : 0;
    }

    const netAfterCommission = roundMoney(grossRevenue - commissionAmount);
    const alreadyPaid = roundMoney(paidMap.get(sellerId)?.totalPaid || 0);
    const payableNow = roundMoney(Math.max(netAfterCommission - alreadyPaid, 0));

    return {
      seller: sellerMap.get(sellerId) || {
        _id: row._id,
        name: 'Unknown seller',
      },
      grossRevenue,
      commissionPercent: effectiveCommissionPercent,
      commissionAmount,
      netAfterCommission,
      alreadyPaid,
      payableNow,
      bookings: row.bookings,
      parkingSpaces: row.parkingSpaces,
      previousPayouts: paidMap.get(sellerId)?.payouts || 0,
    };
  });
};

const getWeeklyPayoutPreview = async ({
  periodStart,
  periodEnd,
  commissionPercent,
}) => {
  const rows = await getWeeklyPayoutPreviewRows({
    periodStart,
    periodEnd,
    commissionPercent,
  });
  const totals = rows.reduce(
    (acc, row) => {
      acc.grossRevenue += row.grossRevenue;
      acc.commissionAmount += row.commissionAmount;
      acc.netAfterCommission += row.netAfterCommission;
      acc.alreadyPaid += row.alreadyPaid;
      acc.payableNow += row.payableNow;
      acc.bookings += row.bookings;
      if(row.payableNow > 0) acc.payableSellers += 1;
      return acc;
    },
    {
      grossRevenue: 0,
      commissionAmount: 0,
      netAfterCommission: 0,
      alreadyPaid: 0,
      payableNow: 0,
      bookings: 0,
      payableSellers: 0,
    }
  );

  Object.keys(totals).forEach((key) => {
    if(typeof totals[key] === 'number') totals[key] = roundMoney(totals[key]);
  });

  return {
    period: { start: periodStart, end: periodEnd },
    commissionPercent,
    totals,
    sellers: rows,
  };
};

const getParkingRevenueBreakdown = async ({
  sellerId,
  periodStart,
  periodEnd,
}) => {
  const match = revenueMatch({ sellerId, periodStart, periodEnd });

  const rows = await Booking.aggregate([
    { $match: match },
    {
      $group: {
        _id: '$parkingSpace',
        totalRevenue: {
          $sum: {
            $ifNull: [
              '$financialBreakdown.parkingRevenue',
              { $ifNull: ['$priceAfterDiscount', { $ifNull: ['$basePrice', '$totalPrice'] }] },
            ],
          },
        },
        totalBookings: { $sum: 1 },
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
      $project: {
        _id: 0,
        parkingSpaceId: '$_id',
        title: { $ifNull: ['$parking.title', 'Deleted parking'] },
        address: '$parking.address',
        totalRevenue: { $round: ['$totalRevenue', 2] },
        totalBookings: 1,
      },
    },
    { $sort: { totalRevenue: -1 } },
  ]);

  return rows;
};

const getRecentPayouts = async ({ sellerId, limit = 10 }) => {
  return PayoutSettlement.find({ seller: sellerId })
    .populate('paidBy', 'name email')
    .sort({ paidAt: -1, createdAt: -1 })
    .limit(limit)
    .lean();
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
  page = 1,
  limit = 25,
  sortField = 'totalCustomerPaid',
  sortOrder = 'desc',
}) => {
  const pageNum = Math.max(1, parseInt(page, 10) || 1);
  const limitNum = Math.max(1, Math.min(100, parseInt(limit, 10) || 25));
  const skip = (pageNum - 1) * limitNum;

  // Build date range filter
  const dateMatch = {};
  if (dateFrom) dateMatch.$gte = new Date(dateFrom);
  if (dateTo) dateMatch.$lte = new Date(dateTo);
  const createdAtMatch = Object.keys(dateMatch).length > 0 ? dateMatch : undefined;

  // Build aggregation - removed hardcoded status/paymentStatus filters to show ALL bookings
  const matchStage = {
    providerId: { $ne: null },
    ...(createdAtMatch && { createdAt: createdAtMatch }),
    ...(status && { status }),
    ...(paymentStatus && { paymentStatus }),
  };

  const aggregation = [
    { $match: matchStage },
    {
      $group: {
        _id: '$providerId',
        totalCustomerPaid: { $sum: { $ifNull: ['$financialBreakdown.customerPaid', '$totalPrice'] } },
        totalNetCustomerPaid: { $sum: NET_CUSTOMER_PAID_EXPR },
        totalCommission: { $sum: zeroIfRefunded('$financialBreakdown.platformCommission') },
        totalParkingRevenue: { $sum: { $ifNull: ['$financialBreakdown.parkingRevenue', '$priceAfterDiscount'] } },
        totalConvenienceFee: { $sum: { $ifNull: ['$financialBreakdown.convenienceFee', 0] } },
        totalHandlingFee: { $sum: { $ifNull: ['$financialBreakdown.handlingFee', 0] } },
        totalGSTOnPlatform: { $sum: { $ifNull: ['$financialBreakdown.gstOnPlatformFees', 0] } },
        totalGSTOnParking: { $sum: { $ifNull: ['$financialBreakdown.gstOnParkingRevenue', 0] } },
        totalGSTOnCommission: { $sum: { $ifNull: ['$financialBreakdown.gstOnCommission', 0] } },
        totalDiscount: { $sum: { $ifNull: ['$financialBreakdown.couponDiscount', 0] } },
        totalRefundAmount: { $sum: REFUND_AMOUNT_EXPR },
        totalVendorNetEarning: { $sum: zeroIfRefunded('$financialBreakdown.vendorNetEarning') },
        bookingCount: { $sum: 1 },
        parkingSpaces: { $addToSet: '$parkingSpace' },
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
              _id: 0,
              vendorId: '$_id',
              vendorName: { $ifNull: ['$vendor.name', 'Unknown Vendor'] },
              vendorEmail: { $ifNull: ['$vendor.email', ''] },
              vendorPhone: { $ifNull: ['$vendor.phone', ''] },
              parkingSpaceCount: { $size: '$parkingSpaces' },
              bookingCount: 1,
              totalCustomerPaid: { $round: ['$totalCustomerPaid', 2] },
              totalNetCustomerPaid: { $round: ['$totalNetCustomerPaid', 2] },
              // "Our earning" — what the platform actually nets, i.e.
              // netCustomerPaid minus whatever the vendor gets (already
              // zeroed on refunded rows upstream). On normal bookings this
              // equals commission + convenience fee + handling fee + GST.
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
              vendorCount: { $sum: 1 },
            },
          },
          {
            $project: {
              _id: 0,
              totalCustomerPaid: { $round: ['$totalCustomerPaid', 2] },
              totalNetCustomerPaid: { $round: ['$totalNetCustomerPaid', 2] },
              // "Our earning" — what the platform actually nets, i.e.
              // netCustomerPaid minus whatever the vendor gets (already
              // zeroed on refunded rows upstream). On normal bookings this
              // equals commission + convenience fee + handling fee + GST.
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
  page = 1,
  limit = 25,
  sortField = 'totalCustomerPaid',
  sortOrder = 'desc',
}) => {
  const pageNum = Math.max(1, parseInt(page, 10) || 1);
  const limitNum = Math.max(1, Math.min(100, parseInt(limit, 10) || 25));
  const skip = (pageNum - 1) * limitNum;

  const dateMatch = {};
  if (dateFrom) dateMatch.$gte = new Date(dateFrom);
  if (dateTo) dateMatch.$lte = new Date(dateTo);
  const createdAtMatch = Object.keys(dateMatch).length > 0 ? dateMatch : undefined;

  const matchStage = {
    providerId: mongoose.Types.ObjectId.isValid(vendorId)
      ? new mongoose.Types.ObjectId(vendorId)
      : vendorId,
    ...(createdAtMatch && { createdAt: createdAtMatch }),
    ...(status && { status }),
    ...(paymentStatus && { paymentStatus }),
  };

  const aggregation = [
    { $match: matchStage },
    {
      $group: {
        _id: '$parkingSpace',
        totalCustomerPaid: { $sum: { $ifNull: ['$financialBreakdown.customerPaid', '$totalPrice'] } },
        totalNetCustomerPaid: { $sum: NET_CUSTOMER_PAID_EXPR },
        totalCommission: { $sum: zeroIfRefunded('$financialBreakdown.platformCommission') },
        totalParkingRevenue: { $sum: { $ifNull: ['$financialBreakdown.parkingRevenue', '$priceAfterDiscount'] } },
        totalConvenienceFee: { $sum: { $ifNull: ['$financialBreakdown.convenienceFee', 0] } },
        totalHandlingFee: { $sum: { $ifNull: ['$financialBreakdown.handlingFee', 0] } },
        totalGSTOnPlatform: { $sum: { $ifNull: ['$financialBreakdown.gstOnPlatformFees', 0] } },
        totalGSTOnParking: { $sum: { $ifNull: ['$financialBreakdown.gstOnParkingRevenue', 0] } },
        totalGSTOnCommission: { $sum: { $ifNull: ['$financialBreakdown.gstOnCommission', 0] } },
        totalDiscount: { $sum: { $ifNull: ['$financialBreakdown.couponDiscount', 0] } },
        totalRefundAmount: { $sum: REFUND_AMOUNT_EXPR },
        totalVendorNetEarning: { $sum: zeroIfRefunded('$financialBreakdown.vendorNetEarning') },
        bookingCount: { $sum: 1 },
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
              _id: 0,
              parkingSpaceId: '$_id',
              parkingTitle: { $ifNull: ['$parking.title', 'Deleted Parking'] },
              address: { $ifNull: ['$parking.address', {}] },
              bookingCount: 1,
              totalCustomerPaid: { $round: ['$totalCustomerPaid', 2] },
              totalNetCustomerPaid: { $round: ['$totalNetCustomerPaid', 2] },
              // "Our earning" — what the platform actually nets, i.e.
              // netCustomerPaid minus whatever the vendor gets (already
              // zeroed on refunded rows upstream). On normal bookings this
              // equals commission + convenience fee + handling fee + GST.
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
              parkingCount: { $sum: 1 },
            },
          },
          {
            $project: {
              _id: 0,
              totalCustomerPaid: { $round: ['$totalCustomerPaid', 2] },
              totalNetCustomerPaid: { $round: ['$totalNetCustomerPaid', 2] },
              // "Our earning" — what the platform actually nets, i.e.
              // netCustomerPaid minus whatever the vendor gets (already
              // zeroed on refunded rows upstream). On normal bookings this
              // equals commission + convenience fee + handling fee + GST.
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

  const dateMatch = {};
  if (dateFrom) dateMatch.$gte = new Date(dateFrom);
  if (dateTo) dateMatch.$lte = new Date(dateTo);
  const createdAtMatch = Object.keys(dateMatch).length > 0 ? dateMatch : undefined;

  // Build match stage - show ALL bookings unless filters are provided
  const matchStage = {
    ...(status ? { status } : {}),
    ...(paymentStatus ? { paymentStatus } : {}),
    ...(vendorId && {
      providerId: mongoose.Types.ObjectId.isValid(vendorId)
        ? new mongoose.Types.ObjectId(vendorId)
        : vendorId,
    }),
    ...(parkingSpaceId && {
      parkingSpace: mongoose.Types.ObjectId.isValid(parkingSpaceId)
        ? new mongoose.Types.ObjectId(parkingSpaceId)
        : parkingSpaceId,
    }),
    ...(createdAtMatch && { createdAt: createdAtMatch }),
  };

  // Add search filter if provided
  if (search) {
    matchStage.$or = [
      { vehicleNumber: { $regex: search, $options: 'i' } },
      { customerName: { $regex: search, $options: 'i' } },
      { contactNumber: { $regex: search, $options: 'i' } },
      { _id: mongoose.Types.ObjectId.isValid(search) ? new mongoose.Types.ObjectId(search) : null },
    ].filter((f) => Object.values(f)[0] !== null);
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
              customerPaid: { $round: [{ $ifNull: ['$financialBreakdown.customerPaid', '$totalPrice'] }, 2] },
              netCustomerPaid: { $round: [NET_CUSTOMER_PAID_EXPR, 2] },
              // "Our earning" on this specific booking — see PLATFORM_EARNING_EXPR.
              platformEarning: { $round: [PLATFORM_EARNING_EXPR, 2] },
              platformCommission: { $round: [zeroIfRefunded('$financialBreakdown.platformCommission'), 2] },
              parkingRevenue: { $round: [{ $ifNull: ['$financialBreakdown.parkingRevenue', '$priceAfterDiscount'] }, 2] },
              convenienceFee: { $round: [{ $ifNull: ['$financialBreakdown.convenienceFee', 0] }, 2] },
              handlingFee: { $round: [{ $ifNull: ['$financialBreakdown.handlingFee', 0] }, 2] },
              gstOnPlatformFees: { $round: [{ $ifNull: ['$financialBreakdown.gstOnPlatformFees', 0] }, 2] },
              gstOnParkingRevenue: { $round: [{ $ifNull: ['$financialBreakdown.gstOnParkingRevenue', 0] }, 2] },
              gstOnCommission: { $round: [{ $ifNull: ['$financialBreakdown.gstOnCommission', 0] }, 2] },
              discountAmount: { $round: [{ $ifNull: ['$financialBreakdown.discountAmount', 0] }, 2] },
              couponDiscount: { $round: [{ $ifNull: ['$financialBreakdown.couponDiscount', 0] }, 2] },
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
              totalCustomerPaid: { $sum: { $ifNull: ['$financialBreakdown.customerPaid', '$totalPrice'] } },
              totalNetCustomerPaid: { $sum: NET_CUSTOMER_PAID_EXPR },
              totalCommission: { $sum: zeroIfRefunded('$financialBreakdown.platformCommission') },
              totalParkingRevenue: { $sum: { $ifNull: ['$financialBreakdown.parkingRevenue', '$priceAfterDiscount'] } },
              totalConvenienceFee: { $sum: { $ifNull: ['$financialBreakdown.convenienceFee', 0] } },
              totalHandlingFee: { $sum: { $ifNull: ['$financialBreakdown.handlingFee', 0] } },
              totalGSTOnPlatform: { $sum: { $ifNull: ['$financialBreakdown.gstOnPlatformFees', 0] } },
              totalGSTOnParking: { $sum: { $ifNull: ['$financialBreakdown.gstOnParkingRevenue', 0] } },
              totalGSTOnCommission: { $sum: { $ifNull: ['$financialBreakdown.gstOnCommission', 0] } },
              // Matches the row-level "Discount ₹" column exactly (which
              // displays discountAmount + couponDiscount combined) — this
              // previously summed discountAmount alone, so this total would
              // silently disagree with its own column whenever couponDiscount
              // was non-zero.
              totalDiscount: {
                $sum: {
                  $add: [
                    { $ifNull: ['$financialBreakdown.discountAmount', 0] },
                    { $ifNull: ['$financialBreakdown.couponDiscount', 0] },
                  ],
                },
              },
              totalRefund: { $sum: REFUND_AMOUNT_EXPR },
              totalVendorNetEarning: { $sum: zeroIfRefunded('$financialBreakdown.vendorNetEarning') },
              transactionCount: { $sum: 1 },
            },
          },
          {
            $project: {
              _id: 0,
              totalCustomerPaid: { $round: ['$totalCustomerPaid', 2] },
              totalNetCustomerPaid: { $round: ['$totalNetCustomerPaid', 2] },
              // "Our earning" — what the platform actually nets, i.e.
              // netCustomerPaid minus whatever the vendor gets (already
              // zeroed on refunded rows upstream). On normal bookings this
              // equals commission + convenience fee + handling fee + GST.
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
              transactionCount: 1,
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

export const buildSellerPanel = async ({ sellerId, periodStart, periodEnd }) => {
  const [
    seller,
    totalParkings,
    totalRevenue,
    weeklyRevenue,
    totalPaidOut,
    weeklyPaidOut,
    parkingBreakdown,
    recentPayouts,
  ] = await Promise.all([
    User.findById(sellerId).select('name email phone').lean(),
    ParkingSpace.countDocuments({ owner: sellerId, isDeleted: { $ne: true } }),
    sumRevenue({ sellerId }),
    sumRevenue({ sellerId, periodStart, periodEnd }),
    sumPaidOut({ sellerId }),
    sumPaidOut({ sellerId, periodStart, periodEnd }),
    getParkingRevenueBreakdown({ sellerId, periodStart, periodEnd }),
    getRecentPayouts({ sellerId }),
  ]);

  return {
    seller,
    period: { start: periodStart, end: periodEnd },
    registeredParkings: totalParkings,
    revenue: {
      totalGenerated: totalRevenue.total,
      thisWeekGenerated: weeklyRevenue.total,
      totalBookings: totalRevenue.bookings,
      thisWeekBookings: weeklyRevenue.bookings,
    },
    payout: {
      totalReceived: totalPaidOut.total,
      thisWeekReceived: weeklyPaidOut.total,
      pendingAmount: Number(
        Math.max(totalRevenue.total - totalPaidOut.total, 0).toFixed(2)
      ),
      thisWeekPending: Number(
        Math.max(weeklyRevenue.total - weeklyPaidOut.total, 0).toFixed(2)
      ),
      totalPayouts: totalPaidOut.payouts,
      thisWeekPayouts: weeklyPaidOut.payouts,
    },
    parkingBreakdown,
    recentPayouts,
  };
};

export const getSellerPayoutPanel = async ({ user, query }) => {
  const { periodStart, periodEnd } = parsePeriod(query);
  const panel = await buildSellerPanel({
    sellerId: user._id,
    periodStart,
    periodEnd,
  });
  return { panel };
};

export const getSuperAdminPayInPanel = async ({ query }) => {
  const { periodStart, periodEnd } = parsePeriod(query);

  const sellerIds = await ParkingSpace.distinct('owner', {
    isDeleted: { $ne: true },
  });
  const sellerPanels = await Promise.all(
    sellerIds.map((sellerId) =>
      buildSellerPanel({ sellerId, periodStart, periodEnd })
    )
  );

  const totals = sellerPanels.reduce(
    (acc, item) => {
      acc.registeredSellers += item.seller ? 1 : 0;
      acc.registeredParkings += item.registeredParkings;
      acc.totalGenerated += item.revenue.totalGenerated;
      acc.thisWeekGenerated += item.revenue.thisWeekGenerated;
      acc.totalPaidOut += item.payout.totalReceived;
      acc.thisWeekPaidOut += item.payout.thisWeekReceived;
      acc.pendingAmount += item.payout.pendingAmount;
      acc.thisWeekPending += item.payout.thisWeekPending;
      return acc;
    },
    {
      registeredSellers: 0,
      registeredParkings: 0,
      totalGenerated: 0,
      thisWeekGenerated: 0,
      totalPaidOut: 0,
      thisWeekPaidOut: 0,
      pendingAmount: 0,
      thisWeekPending: 0,
    }
  );

  Object.keys(totals).forEach((key) => {
    if(typeof totals[key] === 'number')
      totals[key] = Number(totals[key].toFixed(2));
  });

  return {
    period: { start: periodStart, end: periodEnd },
    totals,
    sellers: sellerPanels,
  };
};

export const getSuperAdminSellerPayInDetails = async ({ sellerId, query }) => {
  if(!mongoose.Types.ObjectId.isValid(sellerId)) {
    const error = new Error('Invalid sellerId');
    error.status = 400;
    throw error;
  }

  const { periodStart, periodEnd } = parsePeriod(query);
  const panel = await buildSellerPanel({ sellerId, periodStart, periodEnd });
  return { panel };
};

export const recordSellerPayout = async ({ user, body }) => {
  const {
    sellerId,
    amount,
    weekStart,
    weekEnd,
    paymentMethod = 'manual',
    referenceId,
    note,
    parkingSpaceIds = [],
  } = body || {};

  if(!mongoose.Types.ObjectId.isValid(sellerId)) {
    const error = new Error('Valid sellerId is required');
    error.status = 400;
    throw error;
  }

  const payoutAmount = Number(amount);
  if(!Number.isFinite(payoutAmount) || payoutAmount <= 0) {
    const error = new Error('amount must be greater than 0');
    error.status = 400;
    throw error;
  }

  const periodStart = weekStart ? new Date(weekStart) : startOfWeek();
  const periodEnd = weekEnd ? new Date(weekEnd) : endOfWeek(periodStart);

  if(
    Number.isNaN(periodStart.getTime()) ||
    Number.isNaN(periodEnd.getTime())
  ) {
    const error = new Error('Invalid weekStart or weekEnd');
    error.status = 400;
    throw error;
  }

  const seller = await User.findById(sellerId).select('_id name email');
  if(!seller) {
    const error = new Error('Seller not found');
    error.status = 404;
    throw error;
  }

  const sellerParkingCount = await ParkingSpace.countDocuments({
    owner: sellerId,
    isDeleted: { $ne: true },
  });

  if(sellerParkingCount === 0) {
    const error = new Error('Seller has no registered parking spaces');
    error.status = 400;
    throw error;
  }

  const settlement = await PayoutSettlement.create({
    seller: sellerId,
    amount: Number(payoutAmount.toFixed(2)),
    grossRevenue: Number(payoutAmount.toFixed(2)),
    netAmount: Number(payoutAmount.toFixed(2)),
    periodStart,
    periodEnd,
    paymentMethod,
    referenceId: referenceId || null,
    note: note || null,
    parkingSpaces: parkingSpaceIds,
    paidBy: user._id,
    paidAt: new Date(),
    status: 'paid',
  });

  const panel = await buildSellerPanel({ sellerId, periodStart, periodEnd });

  return {
    message: 'Seller payout recorded successfully',
    settlement,
    panel,
  };
};

export const previewWeeklySellerPayouts = async ({ query }) => {
  const { periodStart, periodEnd } = parsePeriod(query);
  const commissionPercent = parseCommissionPercent(query.commissionPercent);
  const preview = await getWeeklyPayoutPreview({
    periodStart,
    periodEnd,
    commissionPercent,
  });

  return { preview };
};

export const recordWeeklySellerPayouts = async ({ user, body }) => {
  const {
    weekStart,
    weekEnd,
    commissionPercent,
    paymentMethod = 'manual',
    referenceId,
    note,
  } = body || {};
  const { periodStart, periodEnd } = parsePeriod({ weekStart, weekEnd });
  const parsedCommissionPercent = parseCommissionPercent(commissionPercent);
  const preview = await getWeeklyPayoutPreview({
    periodStart,
    periodEnd,
    commissionPercent: parsedCommissionPercent,
  });

  const payableRows = preview.sellers.filter((row) => row.payableNow > 0);
  if(payableRows.length === 0) {
    const error = new Error('No payable seller amount found for this period');
    error.status = 400;
    error.preview = preview;
    throw error;
  }

  const batchId = `weekly-${periodStart.toISOString().slice(0, 10)}-${crypto
    .randomBytes(4)
    .toString('hex')}`;
  const settlements = await PayoutSettlement.insertMany(
    payableRows.map((row, index) => ({
      seller: row.seller._id,
      amount: row.payableNow,
      grossRevenue: row.grossRevenue,
      commissionPercent: parsedCommissionPercent,
      commissionAmount: row.commissionAmount,
      netAmount: row.netAfterCommission,
      periodStart,
      periodEnd,
      paymentMethod,
      referenceId: referenceId ? `${referenceId}-${index + 1}` : batchId,
      batchId,
      payoutType: 'weekly_bulk',
      note: note || null,
      parkingSpaces: row.parkingSpaces,
      paidBy: user._id,
      paidAt: new Date(),
      status: 'paid',
    }))
  );

  const refreshedPreview = await getWeeklyPayoutPreview({
    periodStart,
    periodEnd,
    commissionPercent: parsedCommissionPercent,
  });

  return {
    message: 'Weekly seller payouts recorded successfully',
    batchId,
    settlements,
    preview: refreshedPreview,
  };
};

export const getSellerBookingsPayouts = async ({ user }) => {
  const sellerId = user._id;

  const [settlements, bookings, globalConfig] = await Promise.all([
    PayoutSettlement.find({ seller: sellerId }).lean(),
    Booking.find({
      providerId: sellerId,
      paymentStatus: 'paid',
    })
      .populate('parkingSpace', 'title')
      .sort({ createdAt: -1 })
      .lean(),
    resolveRevenueConfig({ vendorId: sellerId }),
  ]);

  const fallbackRule = globalConfig.commissionRule || { type: 'percentage', value: 10 };
  const holdPeriodHours = globalConfig.withdrawalRule?.holdPeriodHours || 48;

  const result = bookings.map((booking) => {
    const grossAmount = roundMoney(
      booking.financialBreakdown?.parkingRevenue ??
      booking.priceAfterDiscount ??
      booking.basePrice ??
      booking.totalPrice
    );
    let companyStatus = 'outstanding';
    let commissionAmount = roundMoney(booking.financialBreakdown?.platformCommission ?? 0);
    let commissionPercent = grossAmount > 0 ? roundMoney((commissionAmount / grossAmount) * 100) : 0;
    let netAmount = roundMoney(booking.financialBreakdown?.vendorNetEarning ?? (grossAmount - commissionAmount));

    if (!booking.financialBreakdown || booking.financialBreakdown.vendorNetEarning === undefined) {
      if (booking.paymentMethod === 'cash') {
        commissionAmount = 0;
        commissionPercent = 0;
        netAmount = grossAmount;
      } else {
        commissionAmount = applyCommissionRule(fallbackRule, grossAmount);
        commissionPercent = grossAmount > 0 ? roundMoney((commissionAmount / grossAmount) * 100) : 0;
        netAmount = roundMoney(grossAmount - commissionAmount);
      }
    }

    if (booking.paymentMethod === 'cash') {
      companyStatus = 'cash_collected';
    } else {
      const matchingSettlement = settlements.find((s) => {
        const start = new Date(s.periodStart);
        const end = new Date(s.periodEnd);
        const created = new Date(booking.createdAt);
        return created >= start && created <= end;
      });

      if (matchingSettlement) {
        commissionPercent = matchingSettlement.commissionPercent ?? commissionPercent;
        if (matchingSettlement.status === 'paid') {
          companyStatus = 'settled';
        } else if (matchingSettlement.status === 'pending') {
          companyStatus = 'payout_pending';
        }
      } else {
        const now = new Date();
        const endTs = new Date(booking.endTime || booking.createdAt).getTime();
        if (now.getTime() - endTs < holdPeriodHours * 3600 * 1000) {
          companyStatus = 'in_hold_period';
        }
      }
    }

    return {
      _id: booking._id,
      createdAt: booking.createdAt,
      customerName: booking.customerName || 'Anonymous',
      parkingSpaceName: booking.parkingSpace?.title || 'Unknown space',
      vehicleNumber: booking.vehicleNumber || 'N/A',
      totalPrice: grossAmount,
      paymentMethod: booking.paymentMethod || 'cash',
      paymentStatus: booking.paymentStatus,
      companyStatus,
      commissionPercent,
      commissionAmount,
      netAmount,
    };
  });

  return { bookings: result };
};
