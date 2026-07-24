import mongoose from 'mongoose';
import crypto from 'crypto';
import Booking from '../models/Booking.js';
import ParkingSpace from '../models/ParkingSpace.js';
import PayoutSettlement from '../models/PayoutSettlement.js';
import User from '../models/User.js';

const toObjectId = (id) => new mongoose.Types.ObjectId(id);

const startOfWeek = (date = new Date()) => {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  const day = d.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  return d;
};

const endOfWeek = (date = new Date()) => {
  const end = new Date(startOfWeek(date));
  end.setDate(end.getDate() + 7);
  end.setMilliseconds(end.getMilliseconds() - 1);
  return end;
};

const parsePeriod = (query = {}) => {
  const periodStart = query.weekStart ? new Date(query.weekStart) : startOfWeek();
  const periodEnd = query.weekEnd ? new Date(query.weekEnd) : endOfWeek(periodStart);

  if (Number.isNaN(periodStart.getTime()) || Number.isNaN(periodEnd.getTime())) {
    throw new Error('Invalid weekStart or weekEnd');
  }

  periodStart.setHours(0, 0, 0, 0);
  periodEnd.setHours(23, 59, 59, 999);
  return { periodStart, periodEnd };
};

const parseCommissionPercent = (value) => {
  const percent = Number(value ?? 0);
  if (!Number.isFinite(percent) || percent < 0 || percent > 100) {
    throw new Error('commissionPercent must be between 0 and 100');
  }
  return percent;
};

const roundMoney = (value) => Number((Number(value || 0)).toFixed(2));

const revenueMatch = ({ sellerId, periodStart, periodEnd }) => {
  const match = {
    providerId: toObjectId(sellerId),
    status: 'completed',
    paymentStatus: 'paid',
  };

  if (periodStart && periodEnd) {
    match.createdAt = { $gte: periodStart, $lte: periodEnd };
  }

  return match;
};

const sumRevenue = async ({ sellerId, periodStart, periodEnd }) => {
  const result = await Booking.aggregate([
    { $match: revenueMatch({ sellerId, periodStart, periodEnd }) },
    { $group: { _id: null, total: { $sum: '$totalPrice' }, bookings: { $sum: 1 } } },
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

  if (periodStart && periodEnd) {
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

const sumPaidOutForRevenuePeriod = async ({ sellerId, periodStart, periodEnd }) => {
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

const getWeeklyPayoutPreviewRows = async ({ periodStart, periodEnd, commissionPercent }) => {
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
        grossRevenue: { $sum: '$totalPrice' },
        bookings: { $sum: 1 },
        parkingSpaces: { $addToSet: '$parkingSpace' },
      },
    },
    { $sort: { grossRevenue: -1 } },
  ]);

  const sellerIds = revenueRows.map((row) => row._id);
  const [sellers, alreadyPaidRows] = await Promise.all([
    User.find({ _id: { $in: sellerIds } }).select('name email phone').lean(),
    PayoutSettlement.aggregate([
      {
        $match: {
          seller: { $in: sellerIds },
          periodStart,
          periodEnd,
          status: 'paid',
        },
      },
      { $group: { _id: '$seller', totalPaid: { $sum: '$amount' }, payouts: { $sum: 1 } } },
    ]),
  ]);

  const sellerMap = new Map(sellers.map((seller) => [seller._id.toString(), seller]));
  const paidMap = new Map(alreadyPaidRows.map((row) => [row._id.toString(), row]));

  return revenueRows.map((row) => {
    const sellerId = row._id.toString();
    const grossRevenue = roundMoney(row.grossRevenue);
    const commissionAmount = roundMoney((grossRevenue * commissionPercent) / 100);
    const netAfterCommission = roundMoney(grossRevenue - commissionAmount);
    const alreadyPaid = roundMoney(paidMap.get(sellerId)?.totalPaid || 0);
    const payableNow = roundMoney(Math.max(netAfterCommission - alreadyPaid, 0));

    return {
      seller: sellerMap.get(sellerId) || { _id: row._id, name: 'Unknown seller' },
      grossRevenue,
      commissionPercent,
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

const getWeeklyPayoutPreview = async ({ periodStart, periodEnd, commissionPercent }) => {
  const rows = await getWeeklyPayoutPreviewRows({ periodStart, periodEnd, commissionPercent });
  const totals = rows.reduce((acc, row) => {
    acc.grossRevenue += row.grossRevenue;
    acc.commissionAmount += row.commissionAmount;
    acc.netAfterCommission += row.netAfterCommission;
    acc.alreadyPaid += row.alreadyPaid;
    acc.payableNow += row.payableNow;
    acc.bookings += row.bookings;
    if (row.payableNow > 0) acc.payableSellers += 1;
    return acc;
  }, {
    grossRevenue: 0,
    commissionAmount: 0,
    netAfterCommission: 0,
    alreadyPaid: 0,
    payableNow: 0,
    bookings: 0,
    payableSellers: 0,
  });

  Object.keys(totals).forEach((key) => {
    if (typeof totals[key] === 'number') totals[key] = roundMoney(totals[key]);
  });

  return {
    period: { start: periodStart, end: periodEnd },
    commissionPercent,
    totals,
    sellers: rows,
  };
};

const getParkingRevenueBreakdown = async ({ sellerId, periodStart, periodEnd }) => {
  const match = revenueMatch({ sellerId, periodStart, periodEnd });

  const rows = await Booking.aggregate([
    { $match: match },
    {
      $group: {
        _id: '$parkingSpace',
        totalRevenue: { $sum: '$totalPrice' },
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

const buildSellerPanel = async ({ sellerId, periodStart, periodEnd }) => {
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
      pendingAmount: Number(Math.max(totalRevenue.total - totalPaidOut.total, 0).toFixed(2)),
      thisWeekPending: Number(Math.max(weeklyRevenue.total - weeklyPaidOut.total, 0).toFixed(2)),
      totalPayouts: totalPaidOut.payouts,
      thisWeekPayouts: weeklyPaidOut.payouts,
    },
    parkingBreakdown,
    recentPayouts,
  };
};

export const getSellerPayoutPanel = async (req, res) => {
  try {
    const { periodStart, periodEnd } = parsePeriod(req.query);
    const panel = await buildSellerPanel({
      sellerId: req.user._id,
      periodStart,
      periodEnd,
    });

    return res.status(200).json({ success: true, panel });
  } catch (error) {
    return res.status(400).json({ success: false, message: error.message });
  }
};

export const getSuperAdminPayInPanel = async (req, res) => {
  try {
    const { periodStart, periodEnd } = parsePeriod(req.query);

    const sellerIds = await ParkingSpace.distinct('owner', { isDeleted: { $ne: true } });
    const sellerPanels = await Promise.all(
      sellerIds.map((sellerId) => buildSellerPanel({ sellerId, periodStart, periodEnd }))
    );

    const totals = sellerPanels.reduce((acc, item) => {
      acc.registeredSellers += item.seller ? 1 : 0;
      acc.registeredParkings += item.registeredParkings;
      acc.totalGenerated += item.revenue.totalGenerated;
      acc.thisWeekGenerated += item.revenue.thisWeekGenerated;
      acc.totalPaidOut += item.payout.totalReceived;
      acc.thisWeekPaidOut += item.payout.thisWeekReceived;
      acc.pendingAmount += item.payout.pendingAmount;
      acc.thisWeekPending += item.payout.thisWeekPending;
      return acc;
    }, {
      registeredSellers: 0,
      registeredParkings: 0,
      totalGenerated: 0,
      thisWeekGenerated: 0,
      totalPaidOut: 0,
      thisWeekPaidOut: 0,
      pendingAmount: 0,
      thisWeekPending: 0,
    });

    Object.keys(totals).forEach((key) => {
      if (typeof totals[key] === 'number') totals[key] = Number(totals[key].toFixed(2));
    });

    return res.status(200).json({
      success: true,
      period: { start: periodStart, end: periodEnd },
      totals,
      sellers: sellerPanels,
    });
  } catch (error) {
    return res.status(400).json({ success: false, message: error.message });
  }
};

export const getSuperAdminSellerPayInDetails = async (req, res) => {
  try {
    const { sellerId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(sellerId)) {
      return res.status(400).json({ success: false, message: 'Invalid sellerId' });
    }

    const { periodStart, periodEnd } = parsePeriod(req.query);
    const panel = await buildSellerPanel({ sellerId, periodStart, periodEnd });
    return res.status(200).json({ success: true, panel });
  } catch (error) {
    return res.status(400).json({ success: false, message: error.message });
  }
};

export const recordSellerPayout = async (req, res) => {
  try {
    const {
      sellerId,
      amount,
      weekStart,
      weekEnd,
      paymentMethod = 'manual',
      referenceId,
      note,
      parkingSpaceIds = [],
    } = req.body || {};

    if (!mongoose.Types.ObjectId.isValid(sellerId)) {
      return res.status(400).json({ success: false, message: 'Valid sellerId is required' });
    }

    const payoutAmount = Number(amount);
    if (!Number.isFinite(payoutAmount) || payoutAmount <= 0) {
      return res.status(400).json({ success: false, message: 'amount must be greater than 0' });
    }

    const periodStart = weekStart ? new Date(weekStart) : startOfWeek();
    const periodEnd = weekEnd ? new Date(weekEnd) : endOfWeek(periodStart);

    if (Number.isNaN(periodStart.getTime()) || Number.isNaN(periodEnd.getTime())) {
      return res.status(400).json({ success: false, message: 'Invalid weekStart or weekEnd' });
    }

    const seller = await User.findById(sellerId).select('_id name email');
    if (!seller) {
      return res.status(404).json({ success: false, message: 'Seller not found' });
    }

    const sellerParkingCount = await ParkingSpace.countDocuments({
      owner: sellerId,
      isDeleted: { $ne: true },
    });

    if (sellerParkingCount === 0) {
      return res.status(400).json({ success: false, message: 'Seller has no registered parking spaces' });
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
      paidBy: req.user._id,
      paidAt: new Date(),
      status: 'paid',
    });

    const panel = await buildSellerPanel({ sellerId, periodStart, periodEnd });

    return res.status(201).json({
      success: true,
      message: 'Seller payout recorded successfully',
      settlement,
      panel,
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const previewWeeklySellerPayouts = async (req, res) => {
  try {
    const { periodStart, periodEnd } = parsePeriod(req.query);
    const commissionPercent = parseCommissionPercent(req.query.commissionPercent);
    const preview = await getWeeklyPayoutPreview({ periodStart, periodEnd, commissionPercent });

    return res.status(200).json({ success: true, preview });
  } catch (error) {
    return res.status(400).json({ success: false, message: error.message });
  }
};

export const recordWeeklySellerPayouts = async (req, res) => {
  try {
    const { weekStart, weekEnd, commissionPercent, paymentMethod = 'manual', referenceId, note } = req.body || {};
    const { periodStart, periodEnd } = parsePeriod({ weekStart, weekEnd });
    const parsedCommissionPercent = parseCommissionPercent(commissionPercent);
    const preview = await getWeeklyPayoutPreview({
      periodStart,
      periodEnd,
      commissionPercent: parsedCommissionPercent,
    });

    const payableRows = preview.sellers.filter((row) => row.payableNow > 0);
    if (payableRows.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'No payable seller amount found for this period',
        preview,
      });
    }

    const batchId = `weekly-${periodStart.toISOString().slice(0, 10)}-${crypto.randomBytes(4).toString('hex')}`;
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
        paidBy: req.user._id,
        paidAt: new Date(),
        status: 'paid',
      }))
    );

    const refreshedPreview = await getWeeklyPayoutPreview({
      periodStart,
      periodEnd,
      commissionPercent: parsedCommissionPercent,
    });

    return res.status(201).json({
      success: true,
      message: 'Weekly seller payouts recorded successfully',
      batchId,
      settlements,
      preview: refreshedPreview,
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const getSellerBookingsPayouts = async (req, res) => {
  try {
    const sellerId = req.user._id;

    // Fetch settlements for the seller
    const settlements = await PayoutSettlement.find({ seller: sellerId }).lean();

    // Fetch all paid bookings for this provider/seller (sorted by date desc)
    const bookings = await Booking.find({ providerId: sellerId, paymentStatus: 'paid' })
      .populate('parkingSpace', 'title')
      .sort({ createdAt: -1 })
      .lean();

    const result = bookings.map((booking) => {
      const grossAmount = roundMoney(booking.totalPrice);
      let companyStatus = 'outstanding';
      let commissionPercent = 10; // default estimated commission for unsettled

      if (booking.paymentMethod === 'cash') {
        companyStatus = 'cash_collected';
        commissionPercent = 0; // cash payments collected locally
      } else {
        // Find if there is an overlapping payout settlement
        const matchingSettlement = settlements.find((s) => {
          const start = new Date(s.periodStart);
          const end = new Date(s.periodEnd);
          const created = new Date(booking.createdAt);
          return created >= start && created <= end;
        });

        if (matchingSettlement) {
          commissionPercent = matchingSettlement.commissionPercent ?? 0;
          if (matchingSettlement.status === 'paid') {
            companyStatus = 'settled';
          } else if (matchingSettlement.status === 'pending') {
            companyStatus = 'payout_pending';
          }
        }
      }

      const commissionAmount = roundMoney((grossAmount * commissionPercent) / 100);
      const netAmount = roundMoney(grossAmount - commissionAmount);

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

    return res.status(200).json({ success: true, bookings: result });
  } catch (error) {
    console.error('getSellerBookingsPayouts error:', error);
    return res.status(500).json({ success: false, message: 'Server error', error: error.message });
  }
};
<<<<<<< HEAD
=======

>>>>>>> origin/devops
