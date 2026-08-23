import Booking from '../models/Booking.js';
import ParkingSpace from '../models/ParkingSpace.js';
import User from '../models/User.js';
import mongoose from 'mongoose';

/**
 * Get comprehensive statistics for the provider dashboard.
 * @route GET /api/dashboard/provider-stats
 * @access Private (Provider only)
 */
export const getProviderStats = async (req, res) => {
  try {
    const providerId = new mongoose.Types.ObjectId(req.user._id);
    const now = new Date();

    // Total earnings for paid completed bookings
    const earningsResult = await Booking.aggregate([
      { $match: { providerId, status: 'completed', paymentStatus: 'paid' } },
      { $group: { _id: null, totalEarnings: { $sum: '$totalPrice' } } }
    ]);
    const totalEarnings = earningsResult.length > 0 ? earningsResult[0].totalEarnings : 0;

    // Total spaces owned by provider
    const totalSpaces = await ParkingSpace.countDocuments({ owner: providerId, isDeleted: false });
    const parkingSpaceCollection = ParkingSpace.collection.name;

    // Booking status counts for provider
    const bookingStatusCounts = await Booking.aggregate([
      { $match: { providerId } },
      { $group: { _id: '$status', count: { $sum: 1 } } }
    ]);

    const bookingStats = bookingStatusCounts.reduce((acc, item) => {
      acc[item._id] = item.count;
      return acc;
    }, {
      pending: 0,
      accepted: 0,
      completed: 0,
      cancelled: 0,
      active: 0,
      overdue: 0,
      rejected: 0,
      total: 0,
    });
    bookingStats.total = Object.values(bookingStats).reduce((sum, value) => sum + value, 0);

    // Monthly earnings for last 6 months
    const startOfSixMonthsAgo = new Date(now);
    startOfSixMonthsAgo.setMonth(startOfSixMonthsAgo.getMonth() - 5);
    startOfSixMonthsAgo.setDate(1);
    startOfSixMonthsAgo.setHours(0, 0, 0, 0);

    const monthlyEarningsRaw = await Booking.aggregate([
      {
        $match: {
          providerId,
          status: 'completed',
          paymentStatus: 'paid',
          createdAt: { $gte: startOfSixMonthsAgo }
        }
      },
      {
        $group: {
          _id: { year: { $year: '$createdAt' }, month: { $month: '$createdAt' } },
          total: { $sum: '$totalPrice' }
        }
      },
      { $sort: { '_id.year': 1, '_id.month': 1 } }
    ]);

    const monthlyEarnings = [];
    for (let i = 0; i < 6; i += 1) {
      const month = new Date(startOfSixMonthsAgo);
      month.setMonth(startOfSixMonthsAgo.getMonth() + i);
      const year = month.getFullYear();
      const monthIndex = month.getMonth() + 1;
      const record = monthlyEarningsRaw.find(
        (row) => row._id.year === year && row._id.month === monthIndex
      );
      monthlyEarnings.push({
        _id: { year, month: monthIndex },
        total: record ? record.total : 0,
      });
    }

    // Space status counts (Approved, Pending, Inactive)
    const spaceStatusCounts = await ParkingSpace.aggregate([
      { $match: { owner: providerId, isDeleted: false } },
      { $group: { _id: '$status', count: { $sum: 1 } } }
    ]);

    const spaceStats = spaceStatusCounts.reduce((acc, item) => {
      acc[item._id] = item.count;
      return acc;
    }, {
      approved: 0,
      pending: 0,
      inactive: 0,
      total: totalSpaces,
    });

    // Booking trends for last 7 days
    const sevenDaysAgo = new Date(now);
    sevenDaysAgo.setDate(now.getDate() - 6);
    sevenDaysAgo.setHours(0, 0, 0, 0);

    const bookingsLast7DaysRaw = await Booking.aggregate([
      {
        $match: {
          providerId,
          createdAt: { $gte: sevenDaysAgo }
        }
      },
      {
        $group: {
          _id: {
            year: { $year: '$createdAt' },
            month: { $month: '$createdAt' },
            day: { $dayOfMonth: '$createdAt' }
          },
          count: { $sum: 1 }
        }
      },
      { $sort: { '_id.year': 1, '_id.month': 1, '_id.day': 1 } }
    ]);

    const bookingsLast7Days = Array.from({ length: 7 }).map((_, index) => {
      const date = new Date(sevenDaysAgo);
      date.setDate(sevenDaysAgo.getDate() + index);
      const record = bookingsLast7DaysRaw.find((row) =>
        row._id.year === date.getFullYear() &&
        row._id.month === date.getMonth() + 1 &&
        row._id.day === date.getDate()
      );
      return {
        year: date.getFullYear(),
        month: date.getMonth() + 1,
        day: date.getDate(),
        count: record ? record.count : 0,
      };
    });

    const activeBookings = await Booking.countDocuments({ providerId, status: 'active' });
    const overdueCount = await Booking.countDocuments({ providerId, status: 'overdue' });
    const cancelledCount = bookingStats.cancelled || 0;
    const cancellationRate = bookingStats.total > 0
      ? Number(((cancelledCount / bookingStats.total) * 100).toFixed(1))
      : 0;

    const avgSessionResult = await Booking.aggregate([
      {
        $match: {
          providerId,
          status: 'completed',
          startedAt: { $ne: null },
          sessionEndAt: { $ne: null }
        }
      },
      {
        $project: {
          durationMinutes: {
            $divide: [
              { $subtract: ['$sessionEndAt', '$startedAt'] },
              1000 * 60
            ]
          }
        }
      },
      {
        $group: {
          _id: null,
          avgDuration: { $avg: '$durationMinutes' }
        }
      }
    ]);
    const avgSessionMinutes = avgSessionResult.length > 0
      ? Number((avgSessionResult[0].avgDuration || 0).toFixed(0))
      : 0;

    const thirtyDaysAgo = new Date(now);
    thirtyDaysAgo.setDate(now.getDate() - 29);
    thirtyDaysAgo.setHours(0, 0, 0, 0);

    const recentBookingsForUtilization = await Booking.find({
      providerId,
      status: { $in: ['completed', 'active', 'overdue'] },
      endTime: { $gte: thirtyDaysAgo }
    }).select('startTime endTime').lean();

    const totalBookedMilliseconds = recentBookingsForUtilization.reduce((sum, booking) => {
      const start = booking.startTime instanceof Date ? booking.startTime : new Date(booking.startTime);
      const end = booking.endTime instanceof Date ? booking.endTime : new Date(booking.endTime);
      const windowStart = start > thirtyDaysAgo ? start : thirtyDaysAgo;
      const windowEnd = end < now ? end : now;
      if (windowStart < windowEnd) {
        return sum + (windowEnd - windowStart);
      }
      return sum;
    }, 0);

    const totalCapacityHours = totalSpaces * 24 * 30;
    const utilization = totalCapacityHours > 0
      ? Number(((totalBookedMilliseconds / 1000 / 60 / 60) / totalCapacityHours * 100).toFixed(1))
      : 0;

    const startOfCurrentMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const startOfLastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const endOfLastMonth = new Date(now.getFullYear(), now.getMonth(), 0);

    const revenueThisMonthResult = await Booking.aggregate([
      {
        $match: {
          providerId,
          status: 'completed',
          paymentStatus: 'paid',
          createdAt: { $gte: startOfCurrentMonth }
        }
      },
      { $group: { _id: null, total: { $sum: '$totalPrice' } } }
    ]);
    const revenueLastMonthResult = await Booking.aggregate([
      {
        $match: {
          providerId,
          status: 'completed',
          paymentStatus: 'paid',
          createdAt: { $gte: startOfLastMonth, $lte: endOfLastMonth }
        }
      },
      { $group: { _id: null, total: { $sum: '$totalPrice' } } }
    ]);

    const revenueThisMonth = revenueThisMonthResult.length > 0 ? revenueThisMonthResult[0].total : 0;
    const revenueLastMonth = revenueLastMonthResult.length > 0 ? revenueLastMonthResult[0].total : 0;
    const revenueMoM = revenueLastMonth > 0
      ? Number((((revenueThisMonth - revenueLastMonth) / revenueLastMonth) * 100).toFixed(1))
      : null;

    const topSpacesRaw = await Booking.aggregate([
      {
        $match: {
          providerId,
          status: 'completed',
          paymentStatus: 'paid'
        }
      },
      {
        $group: {
          _id: '$parkingSpace',
          revenue: { $sum: '$totalPrice' },
          bookings: { $sum: 1 }
        }
      },
      { $sort: { revenue: -1 } },
      { $limit: 5 },
      {
        $lookup: {
          from: parkingSpaceCollection,
          localField: '_id',
          foreignField: '_id',
          as: 'space'
        }
      },
      {
        $unwind: {
          path: '$space',
          preserveNullAndEmptyArrays: true
        }
      },
      {
        $project: {
          parkingSpaceId: '$_id',
          revenue: 1,
          bookings: 1,
          title: '$space.title',
          address: {
            $cond: [
              { $ifNull: ['$space.address', false] },
              {
                $trim: {
                  input: {
                    $concat: [
                      { $ifNull: ['$space.address.street', ''] },
                      ' ',
                      { $ifNull: ['$space.address.city', ''] },
                      ', ',
                      { $ifNull: ['$space.address.state', ''] }
                    ]
                  }
                }
              },
              null
            ]
          }
        }
      }
    ]);

    const topSpaces = topSpacesRaw.map((item) => ({
      parkingSpaceId: item.parkingSpaceId?.toString(),
      title: item.title || 'Unnamed space',
      address: item.address || 'Address unavailable',
      revenue: item.revenue || 0,
      bookings: item.bookings || 0,
    }));

    const spaces = await ParkingSpace.find({ owner: providerId, isDeleted: false }).select('title').lean();
    const spaceOptions = spaces.map((space) => ({
      parkingSpaceId: space._id.toString(),
      title: space.title || 'Unnamed space',
    }));

    res.status(200).json({
      totalEarnings,
      totalSpaces,
      bookingStats,
      monthlyEarnings,
      spaceStats: {
        ...spaceStats,
        total: totalSpaces,
      },
      activeBookings,
      overdueCount,
      cancellationRate,
      avgSessionMinutes,
      utilization,
      bookingsLast7Days,
      revenueThisMonth,
      revenueLastMonth,
      revenueMoM,
      topSpaces,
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
