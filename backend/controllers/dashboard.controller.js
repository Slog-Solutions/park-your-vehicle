import Booking from '../models/Booking.js';
import ParkingSpace from '../models/ParkingSpace.js';
import User from '../models/User.js';
import SystemConfig from '../models/SystemConfig.js';
import { getAvailabilityForSpaces, getAvailability } from '../services/availabilityService.js';
import mongoose from 'mongoose';

/**
 * Helper to compute deep business analytics for provider dashboard.
 * Can be scoped globally to providerId or specifically to a parkingSpace.
 */
async function computeDeepAnalytics({ providerId, spaceId = null, now }) {
  const baseMatch = {
    providerId,
    ...(spaceId ? { parkingSpace: spaceId } : {}),
  };

  const startOfToday = new Date(now);
  startOfToday.setHours(0, 0, 0, 0);

  const sevenDaysAgo = new Date(now);
  sevenDaysAgo.setDate(now.getDate() - 6);
  sevenDaysAgo.setHours(0, 0, 0, 0);

  const thirtyDaysAgo = new Date(now);
  thirtyDaysAgo.setDate(now.getDate() - 29);
  thirtyDaysAgo.setHours(0, 0, 0, 0);

  const [
    timeframeFacet,
    channelRaw,
    vehicleTypeRaw,
    hourlyTrafficRaw,
    paymentMethodRaw,
    paymentModeRaw,
    customerRaw,
  ] = await Promise.all([
    // 1. Timeframe stats
    Booking.aggregate([
      { $match: { ...baseMatch, status: 'completed', paymentStatus: 'paid' } },
      {
        $facet: {
          today: [
            { $match: { createdAt: { $gte: startOfToday } } },
            { $group: { _id: null, revenue: { $sum: '$totalPrice' }, bookings: { $sum: 1 } } }
          ],
          last7Days: [
            { $match: { createdAt: { $gte: sevenDaysAgo } } },
            { $group: { _id: null, revenue: { $sum: '$totalPrice' }, bookings: { $sum: 1 } } }
          ],
          last30Days: [
            { $match: { createdAt: { $gte: thirtyDaysAgo } } },
            { $group: { _id: null, revenue: { $sum: '$totalPrice' }, bookings: { $sum: 1 } } }
          ],
          allTime: [
            { $group: { _id: null, revenue: { $sum: '$totalPrice' }, bookings: { $sum: 1 } } }
          ]
        }
      }
    ]),

    // 2. Channel breakdown (Online vs Walk-In)
    Booking.aggregate([
      { $match: { ...baseMatch, status: { $in: ['completed', 'active', 'overdue'] } } },
      {
        $group: {
          _id: { $cond: [{ $eq: ['$bookingType', 'walkin'] }, 'walkIn', 'online'] },
          revenue: { $sum: '$totalPrice' },
          bookings: { $sum: 1 }
        }
      }
    ]),

    // 3. Vehicle Type breakdown
    Booking.aggregate([
      { $match: { ...baseMatch, status: { $in: ['completed', 'active', 'overdue'] } } },
      {
        $group: {
          _id: '$vehicleType',
          revenue: { $sum: '$totalPrice' },
          bookings: { $sum: 1 }
        }
      }
    ]),

    // 4. Hourly traffic (24 hours)
    Booking.aggregate([
      { $match: { ...baseMatch, startTime: { $ne: null } } },
      {
        $group: {
          _id: { $hour: '$startTime' },
          count: { $sum: 1 }
        }
      },
      { $sort: { '_id': 1 } }
    ]),

    // 5. Payment method
    Booking.aggregate([
      { $match: { ...baseMatch, paymentStatus: 'paid' } },
      {
        $group: {
          _id: '$paymentMethod',
          revenue: { $sum: '$totalPrice' },
          count: { $sum: 1 }
        }
      }
    ]),

    // 6. Payment mode (pay_in vs pay_out)
    Booking.aggregate([
      { $match: baseMatch },
      {
        $group: {
          _id: '$paymentMode',
          revenue: { $sum: '$totalPrice' },
          count: { $sum: 1 }
        }
      }
    ]),

    // 7. Customer retention / unique customers
    Booking.aggregate([
      { $match: baseMatch },
      {
        $group: {
          _id: { $ifNull: ['$contactNumber', { $ifNull: ['$user', '$customerName'] }] },
          bookingCount: { $sum: 1 }
        }
      }
    ]),
  ]);

  // Process timeframe
  const tf = timeframeFacet[0] || {};
  const timeframeStats = {
    today: {
      revenue: tf.today?.[0]?.revenue || 0,
      bookings: tf.today?.[0]?.bookings || 0,
    },
    last7Days: {
      revenue: tf.last7Days?.[0]?.revenue || 0,
      bookings: tf.last7Days?.[0]?.bookings || 0,
    },
    last30Days: {
      revenue: tf.last30Days?.[0]?.revenue || 0,
      bookings: tf.last30Days?.[0]?.bookings || 0,
    },
    allTime: {
      revenue: tf.allTime?.[0]?.revenue || 0,
      bookings: tf.allTime?.[0]?.bookings || 0,
    },
  };

  // Process channels
  const walkInEntry = channelRaw.find(c => c._id === 'walkIn') || { revenue: 0, bookings: 0 };
  const onlineEntry = channelRaw.find(c => c._id === 'online') || { revenue: 0, bookings: 0 };
  const totalChannelRevenue = (walkInEntry.revenue || 0) + (onlineEntry.revenue || 0);
  const totalChannelBookings = (walkInEntry.bookings || 0) + (onlineEntry.bookings || 0);

  const channelBreakdown = {
    online: {
      revenue: onlineEntry.revenue || 0,
      bookings: onlineEntry.bookings || 0,
      revenuePercent: totalChannelRevenue > 0 ? Number(((onlineEntry.revenue / totalChannelRevenue) * 100).toFixed(1)) : 0,
      bookingsPercent: totalChannelBookings > 0 ? Number(((onlineEntry.bookings / totalChannelBookings) * 100).toFixed(1)) : 0,
    },
    walkIn: {
      revenue: walkInEntry.revenue || 0,
      bookings: walkInEntry.bookings || 0,
      revenuePercent: totalChannelRevenue > 0 ? Number(((walkInEntry.revenue / totalChannelRevenue) * 100).toFixed(1)) : 0,
      bookingsPercent: totalChannelBookings > 0 ? Number(((walkInEntry.bookings / totalChannelBookings) * 100).toFixed(1)) : 0,
    },
  };

  // Process vehicle types
  const vehicleStats = {
    twoWheeler: { revenue: 0, bookings: 0 },
    fourWheeler: { revenue: 0, bookings: 0 },
    heavyWheeler: { revenue: 0, bookings: 0 },
  };
  for (const v of vehicleTypeRaw) {
    if (v._id && vehicleStats[v._id]) {
      vehicleStats[v._id] = {
        revenue: v.revenue || 0,
        bookings: v.bookings || 0,
      };
    }
  }

  // Process hourly traffic
  const hourlyMap = new Map();
  for (const h of hourlyTrafficRaw) {
    if (h._id !== null && h._id !== undefined) {
      hourlyMap.set(h._id, h.count);
    }
  }
  const hourlyTraffic = Array.from({ length: 24 }).map((_, hour) => {
    const label = hour === 0 ? '12 AM' : hour < 12 ? `${hour} AM` : hour === 12 ? '12 PM' : `${hour - 12} PM`;
    return {
      hour,
      label,
      count: hourlyMap.get(hour) || 0,
    };
  });

  // Process payment method
  const paymentMethodStats = {
    cash: { revenue: 0, count: 0 },
    razorpay: { revenue: 0, count: 0 },
    fastag: { revenue: 0, count: 0 },
  };
  for (const p of paymentMethodRaw) {
    if (p._id && paymentMethodStats[p._id]) {
      paymentMethodStats[p._id] = { revenue: p.revenue || 0, count: p.count || 0 };
    }
  }

  // Process payment mode
  const paymentModeStats = {
    pay_in: { revenue: 0, count: 0 },
    pay_out: { revenue: 0, count: 0 },
  };
  for (const m of paymentModeRaw) {
    if (m._id && paymentModeStats[m._id]) {
      paymentModeStats[m._id] = { revenue: m.revenue || 0, count: m.count || 0 };
    }
  }

  // Process customer insights
  const uniqueCustomers = customerRaw.length;
  const repeatCustomers = customerRaw.filter(c => c.bookingCount > 1).length;
  const repeatCustomerRate = uniqueCustomers > 0
    ? Number(((repeatCustomers / uniqueCustomers) * 100).toFixed(1))
    : 0;

  const customerInsights = {
    uniqueCustomers,
    repeatCustomers,
    repeatCustomerRate,
  };

  return {
    timeframeStats,
    channelBreakdown,
    vehicleTypeStats: vehicleStats,
    hourlyTraffic,
    paymentMethodStats,
    paymentModeStats,
    customerInsights,
  };
}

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

    // === LIVE SLOT AVAILABILITY SUMMARY ===
    const spacesDocs = await ParkingSpace.find({ owner: providerId, isDeleted: false });
    const config = await SystemConfig.findOne();
    const availMap = await getAvailabilityForSpaces(spacesDocs, { config });

    let liveTotalCapacity = 0;
    let liveReservedForWalkIn = 0;
    let liveAvailableOnline = 0;
    let liveAvailableWalkIn = 0;
    let liveOccupiedOnline = 0;
    let liveOccupiedWalkIn = 0;
    let liveOccupiedTotal = 0;

    for (const s of spacesDocs) {
      const avail = availMap.get(s._id.toString());
      if (avail) {
        liveTotalCapacity += avail.capacity || 0;
        liveReservedForWalkIn += avail.reserved || 0;
        liveAvailableOnline += avail.available || 0;
        liveAvailableWalkIn += avail.availableForWalkIn || 0;
        liveOccupiedOnline += avail.occupiedOnline || 0;
        liveOccupiedWalkIn += avail.occupiedWalkIn || 0;
        liveOccupiedTotal += avail.occupied || 0;
      }
    }

    const liveOccupancyRate = liveTotalCapacity > 0
      ? Number(((liveOccupiedTotal / liveTotalCapacity) * 100).toFixed(1))
      : 0;

    const liveSlotSummary = {
      totalCapacity: liveTotalCapacity,
      reservedForWalkIn: liveReservedForWalkIn,
      allocatedOnline: Math.max(0, liveTotalCapacity - liveReservedForWalkIn),
      availableOnline: liveAvailableOnline,
      availableWalkIn: liveAvailableWalkIn,
      occupiedOnline: liveOccupiedOnline,
      occupiedWalkIn: liveOccupiedWalkIn,
      totalOccupied: liveOccupiedTotal,
      occupancyRate: liveOccupancyRate,
    };

    // === DEEP BUSINESS ANALYTICS ===
    const deepAnalytics = await computeDeepAnalytics({ providerId, spaceId: null, now });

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
      // Enriched deep analytics
      liveSlotSummary,
      ...deepAnalytics,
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

    // === LIVE SLOT AVAILABILITY FOR THIS SPACE ===
    const config = await SystemConfig.findOne();
    const spaceAvail = await getAvailability(space, { config });
    const liveSlotSummary = spaceAvail ? {
      totalCapacity: spaceAvail.capacity || 0,
      reservedForWalkIn: spaceAvail.reserved || 0,
      allocatedOnline: Math.max(0, (spaceAvail.capacity || 0) - (spaceAvail.reserved || 0)),
      availableOnline: spaceAvail.available || 0,
      availableWalkIn: spaceAvail.availableForWalkIn || 0,
      occupiedOnline: spaceAvail.occupiedOnline || 0,
      occupiedWalkIn: spaceAvail.occupiedWalkIn || 0,
      totalOccupied: spaceAvail.occupied || 0,
      occupancyRate: spaceAvail.capacity > 0
        ? Number(((spaceAvail.occupied / spaceAvail.capacity) * 100).toFixed(1))
        : 0,
    } : {
      totalCapacity: space.totalSpots || 0,
      reservedForWalkIn: 0,
      allocatedOnline: space.totalSpots || 0,
      availableOnline: space.totalSpots || 0,
      availableWalkIn: 0,
      occupiedOnline: 0,
      occupiedWalkIn: 0,
      totalOccupied: 0,
      occupancyRate: 0,
    };

    // === DEEP BUSINESS ANALYTICS FOR THIS SPACE ===
    const deepAnalytics = await computeDeepAnalytics({ providerId, spaceId, now });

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
      // Enriched deep analytics
      liveSlotSummary,
      ...deepAnalytics,
    });
  } catch (error) {
    console.error('Error fetching provider space stats:', error);
    res.status(500).json({ message: 'Server error fetching space statistics', error: error.message });
  }
};
