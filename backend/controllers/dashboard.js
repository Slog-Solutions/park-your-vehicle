import Booking from '../models/Booking.js';
import ParkingSpace from '../models/ParkingSpace.js';
import User from '../models/User.js';
import Rating from '../models/Rating.js';
import mongoose from 'mongoose';

/**
 * Get comprehensive statistics for the provider dashboard.
 * @route GET /api/dashboard/provider-stats
 * @access Private (Provider only)
 */
export const getProviderStats = async (req, res) => {
  try {
    const providerId = new mongoose.Types.ObjectId(req.user._id);
    const { spaceId, startDate, endDate } = req.query;
    const now = new Date();

    const matchQuery = { providerId };
    if (spaceId && mongoose.Types.ObjectId.isValid(spaceId)) {
      matchQuery.parkingSpace = new mongoose.Types.ObjectId(spaceId);
    }

    // Custom Date Range Calculation (if startDate and endDate provided)
    let customDateRevenue = 0;
    let customDateBookingsCount = 0;
    let customDateBreakdown = [];

    if (startDate && endDate) {
      const start = new Date(startDate);
      start.setHours(0, 0, 0, 0);
      const end = new Date(endDate);
      end.setHours(23, 59, 59, 999);

      const customAgg = await Booking.aggregate([
        {
          $match: {
            ...matchQuery,
            status: 'completed',
            paymentStatus: 'paid',
            createdAt: { $gte: start, $lte: end }
          }
        },
        {
          $group: {
            _id: null,
            total: { $sum: '$totalPrice' },
            count: { $sum: 1 }
          }
        }
      ]);

      customDateRevenue = customAgg[0]?.total || 0;
      customDateBookingsCount = customAgg[0]?.count || 0;

      const customRaw = await Booking.aggregate([
        {
          $match: {
            ...matchQuery,
            status: 'completed',
            paymentStatus: 'paid',
            createdAt: { $gte: start, $lte: end }
          }
        },
        {
          $group: {
            _id: {
              year: { $year: '$createdAt' },
              month: { $month: '$createdAt' },
              day: { $dayOfMonth: '$createdAt' }
            },
            revenue: { $sum: '$totalPrice' },
            count: { $sum: 1 }
          }
        },
        { $sort: { '_id.year': 1, '_id.month': 1, '_id.day': 1 } }
      ]);

      const diffMs = end.getTime() - start.getTime();
      const diffDays = Math.min(365, Math.max(1, Math.ceil(diffMs / (1000 * 60 * 60 * 24))));

      customDateBreakdown = Array.from({ length: diffDays }).map((_, i) => {
        const d = new Date(start);
        d.setDate(start.getDate() + i);
        const match = customRaw.find(r => r._id.year === d.getFullYear() && r._id.month === d.getMonth() + 1 && r._id.day === d.getDate());
        return {
          date: d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }),
          fullDate: d.toISOString().split('T')[0],
          revenue: match ? match.revenue : 0,
          count: match ? match.count : 0
        };
      });
    }

    // 1. Time-based Revenue Calculations
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const startOfWeek = new Date(now);
    startOfWeek.setDate(now.getDate() - now.getDay());
    startOfWeek.setHours(0, 0, 0, 0);
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

    const [earningsAllTime, earningsToday, earningsThisWeek, earningsThisMonth] = await Promise.all([
      Booking.aggregate([
        { $match: { ...matchQuery, status: 'completed', paymentStatus: 'paid' } },
        { $group: { _id: null, total: { $sum: '$totalPrice' } } }
      ]),
      Booking.aggregate([
        { $match: { ...matchQuery, status: 'completed', paymentStatus: 'paid', createdAt: { $gte: startOfToday } } },
        { $group: { _id: null, total: { $sum: '$totalPrice' } } }
      ]),
      Booking.aggregate([
        { $match: { ...matchQuery, status: 'completed', paymentStatus: 'paid', createdAt: { $gte: startOfWeek } } },
        { $group: { _id: null, total: { $sum: '$totalPrice' } } },
      ]),
      Booking.aggregate([
        { $match: { ...matchQuery, status: 'completed', paymentStatus: 'paid', createdAt: { $gte: startOfMonth } } },
        { $group: { _id: null, total: { $sum: '$totalPrice' } } }
      ])
    ]);

    const totalEarnings = earningsAllTime[0]?.total || 0;
    const revenueToday = earningsToday[0]?.total || 0;
    const revenueThisWeek = earningsThisWeek[0]?.total || 0;
    const revenueThisMonth = earningsThisMonth[0]?.total || 0;

    // 2. Day-wise Revenue (last 30 days)
    const thirtyDaysAgo = new Date(now);
    thirtyDaysAgo.setDate(now.getDate() - 29);
    thirtyDaysAgo.setHours(0, 0, 0, 0);

    const dayWiseRaw = await Booking.aggregate([
      {
        $match: {
          ...matchQuery,
          status: 'completed',
          paymentStatus: 'paid',
          createdAt: { $gte: thirtyDaysAgo }
        }
      },
      {
        $group: {
          _id: {
            year: { $year: '$createdAt' },
            month: { $month: '$createdAt' },
            day: { $dayOfMonth: '$createdAt' }
          },
          revenue: { $sum: '$totalPrice' },
          count: { $sum: 1 }
        }
      },
      { $sort: { '_id.year': 1, '_id.month': 1, '_id.day': 1 } }
    ]);

    const dayWiseRevenue = Array.from({ length: 30 }).map((_, i) => {
      const d = new Date(thirtyDaysAgo);
      d.setDate(thirtyDaysAgo.getDate() + i);
      const match = dayWiseRaw.find(r => r._id.year === d.getFullYear() && r._id.month === d.getMonth() + 1 && r._id.day === d.getDate());
      return {
        date: d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }),
        fullDate: d.toISOString().split('T')[0],
        revenue: match ? match.revenue : 0,
        count: match ? match.count : 0
      };
    });

    // 3. Week-wise Revenue (last 12 weeks)
    const twelveWeeksAgo = new Date(now);
    twelveWeeksAgo.setDate(now.getDate() - 84);

    const weekWiseRaw = await Booking.aggregate([
      {
        $match: {
          ...matchQuery,
          status: 'completed',
          paymentStatus: 'paid',
          createdAt: { $gte: twelveWeeksAgo }
        }
      },
      {
        $group: {
          _id: {
            year: { $year: '$createdAt' },
            week: { $week: '$createdAt' }
          },
          revenue: { $sum: '$totalPrice' },
          count: { $sum: 1 }
        }
      },
      { $sort: { '_id.year': 1, '_id.week': 1 } }
    ]);

    const weekWiseRevenue = weekWiseRaw.map(w => ({
      weekLabel: `W${w._id.week} (${w._id.year})`,
      revenue: w.revenue || 0,
      count: w.count || 0
    }));

    // 4. Month-wise Revenue (last 12 months)
    const startOfTwelveMonthsAgo = new Date(now.getFullYear(), now.getMonth() - 11, 1);
    const monthWiseRaw = await Booking.aggregate([
      {
        $match: {
          ...matchQuery,
          status: 'completed',
          paymentStatus: 'paid',
          createdAt: { $gte: startOfTwelveMonthsAgo }
        }
      },
      {
        $group: {
          _id: {
            year: { $year: '$createdAt' },
            month: { $month: '$createdAt' }
          },
          revenue: { $sum: '$totalPrice' },
          count: { $sum: 1 }
        }
      },
      { $sort: { '_id.year': 1, '_id.month': 1 } }
    ]);

    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const monthWiseRevenue = Array.from({ length: 12 }).map((_, i) => {
      const m = new Date(startOfTwelveMonthsAgo);
      m.setMonth(startOfTwelveMonthsAgo.getMonth() + i);
      const yr = m.getFullYear();
      const mo = m.getMonth() + 1;
      const match = monthWiseRaw.find(r => r._id.year === yr && r._id.month === mo);
      return {
        monthLabel: `${monthNames[mo - 1]} ${String(yr).slice(2)}`,
        revenue: match ? match.revenue : 0,
        count: match ? match.count : 0
      };
    });

    // 5. Booking Status Counts & Lists
    const spaceFilterObj = matchQuery.parkingSpace ? { parkingSpace: matchQuery.parkingSpace } : {};
    const totalSpaces = await ParkingSpace.countDocuments({ owner: providerId, isDeleted: false, ...spaceFilterObj });

    const [liveBookingsList, incomingBookingsList, completedBookingsList, bookingStatusCounts] = await Promise.all([
      Booking.find({ providerId, status: { $in: ['active', 'overdue'] }, ...spaceFilterObj })
        .populate('user', 'name phone contactNumber')
        .populate('parkingSpace', 'title address')
        .sort({ startTime: -1 })
        .limit(20)
        .lean(),
      Booking.find({ providerId, status: { $in: ['pending', 'accepted', 'confirmed'] }, ...spaceFilterObj })
        .populate('user', 'name phone contactNumber')
        .populate('parkingSpace', 'title address')
        .sort({ startTime: 1 })
        .limit(20)
        .lean(),
      Booking.find({ providerId, status: 'completed', ...spaceFilterObj })
        .populate('user', 'name phone contactNumber')
        .populate('parkingSpace', 'title address')
        .sort({ createdAt: -1 })
        .limit(20)
        .lean(),
      Booking.aggregate([
        { $match: matchQuery },
        { $group: { _id: '$status', count: { $sum: 1 } } }
      ])
    ]);

    const bookingStats = bookingStatusCounts.reduce((acc, item) => {
      acc[item._id] = item.count;
      return acc;
    }, { pending: 0, accepted: 0, completed: 0, cancelled: 0, active: 0, overdue: 0, rejected: 0, total: 0 });
    bookingStats.total = Object.values(bookingStats).reduce((s, v) => s + v, 0);

    // 6. Ratings & Reviews Summary
    const ratingFilterObj = { toUser: providerId };
    if (matchQuery.parkingSpace) {
      ratingFilterObj.parkingSpace = matchQuery.parkingSpace;
    }

    const [ratingsAgg, recentReviews] = await Promise.all([
      Rating.aggregate([
        { $match: ratingFilterObj },
        {
          $group: {
            _id: null,
            avgScore: { $avg: '$score' },
            total: { $sum: 1 },
            s1: { $sum: { $cond: [{ $eq: ['$score', 1] }, 1, 0] } },
            s2: { $sum: { $cond: [{ $eq: ['$score', 2] }, 1, 0] } },
            s3: { $sum: { $cond: [{ $eq: ['$score', 3] }, 1, 0] } },
            s4: { $sum: { $cond: [{ $eq: ['$score', 4] }, 1, 0] } },
            s5: { $sum: { $cond: [{ $eq: ['$score', 5] }, 1, 0] } },
          }
        }
      ]),
      Rating.find(ratingFilterObj)
        .populate('fromUser', 'name email')
        .populate('parkingSpace', 'title')
        .sort({ createdAt: -1 })
        .limit(10)
        .lean()
    ]);

    const rAgg = ratingsAgg[0] || { avgScore: 0, total: 0, s1: 0, s2: 0, s3: 0, s4: 0, s5: 0 };
    const ratingsSummary = {
      averageRating: Number((rAgg.avgScore || 0).toFixed(1)),
      totalRatings: rAgg.total || 0,
      breakdown: {
        5: rAgg.s5 || 0,
        4: rAgg.s4 || 0,
        3: rAgg.s3 || 0,
        2: rAgg.s2 || 0,
        1: rAgg.s1 || 0,
      },
      recentReviews: recentReviews.map(r => ({
        _id: r._id,
        userName: r.fromUser?.name || 'Customer',
        score: r.score,
        comment: r.comment,
        spaceTitle: r.parkingSpace?.title || 'Parking Space',
        createdAt: r.createdAt
      }))
    };

    const spaces = await ParkingSpace.find({ owner: providerId, isDeleted: false }).select('title address').lean();
    const spaceOptions = spaces.map(s => ({
      parkingSpaceId: s._id.toString(),
      title: s.title || 'Unnamed space',
      address: s.address || ''
    }));

    res.status(200).json({
      success: true,
      totalEarnings,
      revenueToday,
      revenueThisWeek,
      revenueThisMonth,
      customDateRevenue,
      customDateBookingsCount,
      customDateBreakdown,
      dayWiseRevenue,
      weekWiseRevenue,
      monthWiseRevenue,
      totalSpaces,
      bookingStats,
      activeBookings: bookingStats.active || 0,
      overdueCount: bookingStats.overdue || 0,
      liveBookings: liveBookingsList,
      incomingBookings: incomingBookingsList,
      completedBookings: completedBookingsList,
      ratingsSummary,
      spaces: spaceOptions,
    });
  } catch (error) {
    console.error('Error fetching provider stats:', error);
    res.status(500).json({ message: 'Server error fetching dashboard statistics', error: error.message });
  }
};

export const getProviderSpaceStats = async (req, res) => {
  try {
    const providerId = new mongoose.Types.ObjectId(req.user._id);
    const spaceId = new mongoose.Types.ObjectId(req.params.spaceId);
    const now = new Date();

    const space = await ParkingSpace.findOne({ _id: spaceId, owner: providerId, isDeleted: false }).lean();
    if (!space) {
      return res.status(404).json({ message: 'Parking space not found' });
    }

    const [totalBookings, activeCount, overdueCountSpace, cancelledCount] = await Promise.all([
      Booking.countDocuments({ providerId, parkingSpace: spaceId }),
      Booking.countDocuments({ providerId, parkingSpace: spaceId, status: 'active' }),
      Booking.countDocuments({ providerId, parkingSpace: spaceId, status: 'overdue' }),
      Booking.countDocuments({ providerId, parkingSpace: spaceId, status: 'cancelled' }),
    ]);

    const cancellationRateSpace = totalBookings > 0 ? Number(((cancelledCount / totalBookings) * 100).toFixed(1)) : 0;

    const [completedCount, pendingCount, earningsResult, avgSessionResult] = await Promise.all([
      Booking.countDocuments({ providerId, parkingSpace: spaceId, status: 'completed' }),
      Booking.countDocuments({ providerId, parkingSpace: spaceId, status: 'pending' }),
      Booking.aggregate([
        { $match: { providerId, parkingSpace: spaceId, status: 'completed', paymentStatus: 'paid' } },
        { $group: { _id: null, total: { $sum: '$totalPrice' } } }
      ]),
      Booking.aggregate([
        { $match: { providerId, parkingSpace: spaceId, status: 'completed', startedAt: { $ne: null }, sessionEndAt: { $ne: null } } },
        { $project: { durationMinutes: { $divide: [{ $subtract: ['$sessionEndAt', '$startedAt'] }, 1000 * 60] } } },
        { $group: { _id: null, avgDuration: { $avg: '$durationMinutes' } } }
      ])
    ]);

    const revenue = (earningsResult && earningsResult.length > 0) ? earningsResult[0].total : 0;
    const avgSessionMinutesSpace = (avgSessionResult && avgSessionResult.length > 0) ? Math.round(avgSessionResult[0].avgDuration || 0) : 0;

    const thirtyDaysAgo = new Date(now);
    thirtyDaysAgo.setDate(now.getDate() - 29);
    thirtyDaysAgo.setHours(0, 0, 0, 0);

    const recentBookingsForSpace = await Booking.find({
      providerId,
      parkingSpace: spaceId,
      status: { $in: ['completed', 'active', 'overdue'] },
      endTime: { $gte: thirtyDaysAgo }
    }).select('startTime endTime').lean();

    const totalBookedMsSpace = recentBookingsForSpace.reduce((sum, booking) => {
      const start = booking.startTime instanceof Date ? booking.startTime : new Date(booking.startTime);
      const end = booking.endTime instanceof Date ? booking.endTime : new Date(booking.endTime);
      const windowStart = start > thirtyDaysAgo ? start : thirtyDaysAgo;
      const windowEnd = end < now ? end : now;
      if (windowStart < windowEnd) return sum + (windowEnd - windowStart);
      return sum;
    }, 0);

    const capacityHoursSpace = (space.totalSpots || 1) * 24 * 30;
    const utilizationSpace = capacityHoursSpace > 0
      ? Number(((totalBookedMsSpace / 1000 / 60 / 60) / capacityHoursSpace * 100).toFixed(1))
      : 0;

    res.status(200).json({
      parkingSpaceId: spaceId.toString(),
      title: space.title || 'Unnamed space',
      address: space.address || null,
      totalSpots: space.totalSpots || 1,
      revenue,
      bookings: totalBookings,
      active: activeCount,
      overdue: overdueCountSpace,
      cancelled: cancelledCount,
      cancellationRate: cancellationRateSpace,
      utilization: utilizationSpace,
      completedBookings: completedCount,
      pendingRequests: pendingCount,
      avgSessionMinutes: avgSessionMinutesSpace,
    });
  } catch (error) {
    console.error('Error fetching provider space stats:', error);
    res.status(500).json({ message: 'Server error fetching space statistics', error: error.message });
  }
};
