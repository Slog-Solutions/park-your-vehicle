import Booking from '../models/Booking.js';
import ParkingSpace from '../models/ParkingSpace.js';
import User from '../models/User.js';
import SystemConfig, { getSystemConfigCached } from '../models/SystemConfig.js';
import { getAvailabilityForSpaces } from '../services/availabilityService.js';
import mongoose from 'mongoose';
import { logger } from '../utils/logger.js';

export async function computeDeepAnalytics(providerId, { timeframe = '30d', spaceId = 'all' } = {}) {
  const now = new Date();
  let startDate = null;

  if (timeframe === 'today') {
    startDate = new Date(now);
    startDate.setHours(0, 0, 0, 0);
  } else if (timeframe === '7d') {
    startDate = new Date(now);
    startDate.setDate(now.getDate() - 6);
    startDate.setHours(0, 0, 0, 0);
  } else if (timeframe === '30d') {
    startDate = new Date(now);
    startDate.setDate(now.getDate() - 29);
    startDate.setHours(0, 0, 0, 0);
  }

  const baseMatch = { providerId };
  if (spaceId && spaceId !== 'all' && mongoose.Types.ObjectId.isValid(spaceId)) {
    baseMatch.parkingSpace = new mongoose.Types.ObjectId(spaceId);
  }
  const timeMatch = { ...baseMatch };
  if (startDate) {
    timeMatch.createdAt = { $gte: startDate };
  }

  const [
    channelStatsRaw,
    vehicleStatsRaw,
    paymentStatsRaw,
    hourlyStatsRaw,
    customerStatsRaw,
    spacesList,
    sysConfig,
  ] = await Promise.all([
    // Channel Breakdown (online vs walkin vs other)
    Booking.aggregate([
      { $match: timeMatch },
      {
        $group: {
          _id: { $ifNull: ['$bookingType', 'buyer'] },
          count: { $sum: 1 },
          revenue: {
            $sum: {
              $cond: [{ $eq: ['$paymentStatus', 'paid'] }, '$totalPrice', 0]
            }
          },
          vendorEarning: {
            $sum: {
              $cond: [
                { $eq: ['$paymentStatus', 'paid'] },
                {
                  $cond: [
                    { $gt: [{ $ifNull: ['$financialBreakdown.vendorNetEarning', 0] }, 0] },
                    '$financialBreakdown.vendorNetEarning',
                    {
                      $cond: [
                        { $gt: [{ $ifNull: ['$financialBreakdown.parkingRevenue', 0] }, 0] },
                        '$financialBreakdown.parkingRevenue',
                        '$totalPrice'
                      ]
                    }
                  ]
                },
                0
              ]
            }
          },
          completed: {
            $sum: { $cond: [{ $eq: ['$status', 'completed'] }, 1, 0] }
          },
          active: {
            $sum: { $cond: [{ $eq: ['$status', 'active'] }, 1, 0] }
          }
        }
      }
    ]),

    // Vehicle Type Breakdown
    Booking.aggregate([
      { $match: timeMatch },
      {
        $group: {
          _id: { $ifNull: ['$vehicleType', 'twoWheeler'] },
          count: { $sum: 1 },
          revenue: {
            $sum: {
              $cond: [{ $eq: ['$paymentStatus', 'paid'] }, '$totalPrice', 0]
            }
          },
          vendorEarning: {
            $sum: {
              $cond: [
                { $eq: ['$paymentStatus', 'paid'] },
                {
                  $cond: [
                    { $gt: [{ $ifNull: ['$financialBreakdown.vendorNetEarning', 0] }, 0] },
                    '$financialBreakdown.vendorNetEarning',
                    {
                      $cond: [
                        { $gt: [{ $ifNull: ['$financialBreakdown.parkingRevenue', 0] }, 0] },
                        '$financialBreakdown.parkingRevenue',
                        '$totalPrice'
                      ]
                    }
                  ]
                },
                0
              ]
            }
          }
        }
      }
    ]),

    // Payment Method Breakdown
    Booking.aggregate([
      { $match: timeMatch },
      {
        $group: {
          _id: { $ifNull: ['$paymentMethod', 'razorpay'] },
          count: { $sum: 1 },
          revenue: {
            $sum: {
              $cond: [{ $eq: ['$paymentStatus', 'paid'] }, '$totalPrice', 0]
            }
          }
        }
      }
    ]),

    // 24-hr traffic heatmap
    Booking.aggregate([
      { $match: timeMatch },
      {
        $group: {
          _id: { $hour: '$createdAt' },
          count: { $sum: 1 },
          revenue: {
            $sum: {
              $cond: [{ $eq: ['$paymentStatus', 'paid'] }, '$totalPrice', 0]
            }
          }
        }
      },
      { $sort: { '_id': 1 } }
    ]),

    // Customer metrics
    Booking.aggregate([
      { $match: timeMatch },
      {
        $group: {
          _id: '$user',
          bookingCount: { $sum: 1 },
          spent: {
            $sum: {
              $cond: [{ $eq: ['$paymentStatus', 'paid'] }, '$totalPrice', 0]
            }
          }
        }
      }
    ]),

    // Live capacity across provider spaces
    ParkingSpace.find({
      owner: providerId,
      isDeleted: false,
      ...(spaceId && spaceId !== 'all' && mongoose.Types.ObjectId.isValid(spaceId) ? { _id: spaceId } : {})
    }).lean(),

    getSystemConfigCached()
  ]);

  // Channel processing
  let totalBookingsInPeriod = 0;
  let totalRevenueInPeriod = 0;
  channelStatsRaw.forEach(c => {
    totalBookingsInPeriod += c.count;
    totalRevenueInPeriod += c.revenue;
  });

  const channels = {
    online: { bookings: 0, revenue: 0, vendorEarning: 0, completed: 0, active: 0, bookingShare: 0, revenueShare: 0 },
    walkIn: { bookings: 0, revenue: 0, vendorEarning: 0, completed: 0, active: 0, bookingShare: 0, revenueShare: 0 },
    fastag: { bookings: 0, revenue: 0, vendorEarning: 0, completed: 0, active: 0, bookingShare: 0, revenueShare: 0 },
  };

  channelStatsRaw.forEach(c => {
    const key = c._id === 'walkin' ? 'walkIn' : (c._id === 'fastag' ? 'fastag' : 'online');
    if (channels[key]) {
      channels[key].bookings += c.count;
      channels[key].revenue += c.revenue;
      channels[key].vendorEarning = Number(((channels[key].vendorEarning || 0) + (c.vendorEarning || 0)).toFixed(2));
      channels[key].completed += c.completed;
      channels[key].active += c.active;
    }
  });

  if (totalBookingsInPeriod > 0) {
    channels.online.bookingShare = Number(((channels.online.bookings / totalBookingsInPeriod) * 100).toFixed(1));
    channels.walkIn.bookingShare = Number(((channels.walkIn.bookings / totalBookingsInPeriod) * 100).toFixed(1));
    channels.fastag.bookingShare = Number(((channels.fastag.bookings / totalBookingsInPeriod) * 100).toFixed(1));
  }
  if (totalRevenueInPeriod > 0) {
    channels.online.revenueShare = Number(((channels.online.revenue / totalRevenueInPeriod) * 100).toFixed(1));
    channels.walkIn.revenueShare = Number(((channels.walkIn.revenue / totalRevenueInPeriod) * 100).toFixed(1));
    channels.fastag.revenueShare = Number(((channels.fastag.revenue / totalRevenueInPeriod) * 100).toFixed(1));
  }

  // Vehicles processing
  const vehicles = {
    twoWheeler: { bookings: 0, revenue: 0, vendorEarning: 0, share: 0 },
    fourWheeler: { bookings: 0, revenue: 0, vendorEarning: 0, share: 0 },
    heavyWheeler: { bookings: 0, revenue: 0, vendorEarning: 0, share: 0 },
  };

  vehicleStatsRaw.forEach(v => {
    if (vehicles[v._id]) {
      vehicles[v._id].bookings += v.count;
      vehicles[v._id].revenue += v.revenue;
      vehicles[v._id].vendorEarning = Number(((vehicles[v._id].vendorEarning || 0) + (v.vendorEarning || 0)).toFixed(2));
      if (totalBookingsInPeriod > 0) {
        vehicles[v._id].share = Number(((v.count / totalBookingsInPeriod) * 100).toFixed(1));
      }
    }
  });

  // Payment processing
  const paymentMethods = {
    cash: { bookings: 0, revenue: 0 },
    razorpay: { bookings: 0, revenue: 0 },
    fastag: { bookings: 0, revenue: 0 },
    other: { bookings: 0, revenue: 0 },
  };
  paymentStatsRaw.forEach(p => {
    const k = ['cash', 'razorpay', 'fastag'].includes(p._id) ? p._id : 'other';
    paymentMethods[k].bookings += p.count;
    paymentMethods[k].revenue += p.revenue;
  });

  // Hourly Heatmap (0..23)
  const hourlyTraffic = Array.from({ length: 24 }).map((_, h) => {
    const found = hourlyStatsRaw.find(row => row._id === h);
    return {
      hour: h,
      label: `${h}:00`,
      count: found ? found.count : 0,
      revenue: found ? found.revenue : 0,
    };
  });

  // Customer insights
  const uniqueCustomers = customerStatsRaw.length;
  const repeatCustomers = customerStatsRaw.filter(c => c.bookingCount > 1).length;
  const repeatCustomerRate = uniqueCustomers > 0
    ? Number(((repeatCustomers / uniqueCustomers) * 100).toFixed(1))
    : 0;

  // Live Capacity across spaces
  const availMap = await getAvailabilityForSpaces(spacesList, { config: sysConfig });
  let liveCapacity = 0;
  let liveOccupied = 0;
  let liveOnlineAvailable = 0;
  let liveWalkInReserved = 0;
  let liveWalkInAvailable = 0;

  for (const space of spacesList) {
    const avail = availMap.get(space._id.toString());
    if (avail) {
      liveCapacity += avail.capacity;
      liveOccupied += avail.occupied;
      liveOnlineAvailable += avail.available;
      liveWalkInReserved += avail.reserved;
      liveWalkInAvailable += avail.walkInQuotaAvailable;
    } else {
      const cap = Number(space.totalSpots || 0);
      const pct = typeof space.walkInReservePercent === 'number' ? space.walkInReservePercent : (sysConfig?.walkInReservePercent || 10);
      const res = Math.max(1, Math.ceil(cap * (pct / 100)));
      liveCapacity += cap;
      liveOnlineAvailable += Math.max(0, cap - res);
      liveWalkInReserved += res;
      liveWalkInAvailable += res;
    }
  }

  const liveOccupancyRate = liveCapacity > 0
    ? Number(((liveOccupied / liveCapacity) * 100).toFixed(1))
    : 0;

  return {
    timeframe,
    spaceId,
    overview: {
      totalRevenue: totalRevenueInPeriod,
      totalBookings: totalBookingsInPeriod,
      completedBookings: channels.online.completed + channels.walkIn.completed,
      activeBookings: channels.online.active + channels.walkIn.active,
    },
    channels,
    vehicles,
    paymentMethods,
    hourlyTraffic,
    customerInsights: {
      uniqueCustomers,
      repeatCustomers,
      repeatCustomerRate,
    },
    liveCapacitySummary: {
      totalSpaces: spacesList.length,
      totalCapacity: liveCapacity,
      currentlyOccupied: liveOccupied,
      onlineAvailable: liveOnlineAvailable,
      walkInReserved: liveWalkInReserved,
      walkInAvailable: liveWalkInAvailable,
      occupancyRate: liveOccupancyRate,
    }
  };
}

/**
 */
export const getProviderStats = async (req, res) => {
  try {
    const providerId = new mongoose.Types.ObjectId(req.user._id);
    const now = new Date();
    const { timeframe = '30d', spaceId = 'all' } = req.query;

    let startDate = null;
    if (timeframe === 'today') {
      startDate = new Date(now);
      startDate.setHours(0, 0, 0, 0);
    } else if (timeframe === '7d') {
      startDate = new Date(now);
      startDate.setDate(now.getDate() - 6);
      startDate.setHours(0, 0, 0, 0);
    } else if (timeframe === '30d') {
      startDate = new Date(now);
      startDate.setDate(now.getDate() - 29);
      startDate.setHours(0, 0, 0, 0);
    }

    const baseMatch = { providerId };
    if (spaceId && spaceId !== 'all' && mongoose.Types.ObjectId.isValid(spaceId)) {
      baseMatch.parkingSpace = new mongoose.Types.ObjectId(spaceId);
    }
    const timeMatch = { ...baseMatch };
    if (startDate) {
      timeMatch.createdAt = { $gte: startDate };
    }

    // Monthly earnings calculation boundary
    const startOfSixMonthsAgo = new Date(now);
    startOfSixMonthsAgo.setMonth(startOfSixMonthsAgo.getMonth() - 5);
    startOfSixMonthsAgo.setDate(1);
    startOfSixMonthsAgo.setHours(0, 0, 0, 0);

    // Parallelize all 4 independent aggregations to eliminate sequential database round-trips
    const [earningsResult, totalSpaces, bookingStatusCounts, monthlyEarningsRaw] = await Promise.all([
      // 1. Total vendor earnings for paid bookings in timeframe.
      // Matches the CSV export logic: uses vendorNetEarning (after platform commission)
      // with parkingRevenue or totalPrice as fallback, including all paid bookings.
      Booking.aggregate([
        {
          $match: {
            ...timeMatch,
            paymentStatus: 'paid'
          }
        },
        {
          $group: {
            _id: null,
            totalEarnings: {
              $sum: {
                $cond: [
                  { $gt: [{ $ifNull: ['$financialBreakdown.vendorNetEarning', 0] }, 0] },
                  '$financialBreakdown.vendorNetEarning',
                  {
                    $cond: [
                      { $gt: [{ $ifNull: ['$financialBreakdown.parkingRevenue', 0] }, 0] },
                      '$financialBreakdown.parkingRevenue',
                      '$totalPrice'
                    ]
                  }
                ]
              }
            }
          }
        }
      ]),

      // 2. Total spaces owned by provider
      ParkingSpace.countDocuments({ owner: providerId, isDeleted: false }),

      // 3. Booking status counts for provider in timeframe
      Booking.aggregate([
        { $match: timeMatch },
        { $group: { _id: '$status', count: { $sum: 1 } } }
      ]),

      // 4. Monthly earnings for last 6 months
      Booking.aggregate([
        {
          $match: {
            ...baseMatch,
            paymentStatus: 'paid',
            createdAt: { $gte: startOfSixMonthsAgo }
          }
        },
        {
          $group: {
            _id: { year: { $year: '$createdAt' }, month: { $month: '$createdAt' } },
            total: {
              $sum: {
                $cond: [
                  { $gt: [{ $ifNull: ['$financialBreakdown.vendorNetEarning', 0] }, 0] },
                  '$financialBreakdown.vendorNetEarning',
                  {
                    $cond: [
                      { $gt: [{ $ifNull: ['$financialBreakdown.parkingRevenue', 0] }, 0] },
                      '$financialBreakdown.parkingRevenue',
                      '$totalPrice'
                    ]
                  }
                ]
              }
            }
          }
        },
        { $sort: { '_id.year': 1, '_id.month': 1 } }
      ])
    ]);

    const totalEarnings = earningsResult.length > 0 ? earningsResult[0].totalEarnings : 0;
    const parkingSpaceCollection = ParkingSpace.collection.name;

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

    // Booking trends for last 7 days and daily/today earnings
    const sevenDaysAgo = new Date(now);
    sevenDaysAgo.setDate(now.getDate() - 6);
    sevenDaysAgo.setHours(0, 0, 0, 0);

    const startOfToday = new Date(now);
    startOfToday.setHours(0, 0, 0, 0);

    const [bookingsLast7DaysRaw, todayEarningsRaw, weeklyEarningsRaw] = await Promise.all([
      Booking.aggregate([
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
            count: { $sum: 1 },
            revenue: {
              $sum: {
                $cond: [
                  { $eq: ['$paymentStatus', 'paid'] },
                  {
                    $cond: [
                      { $gt: [{ $ifNull: ['$financialBreakdown.vendorNetEarning', 0] }, 0] },
                      '$financialBreakdown.vendorNetEarning',
                      {
                        $cond: [
                          { $gt: [{ $ifNull: ['$financialBreakdown.parkingRevenue', 0] }, 0] },
                          '$financialBreakdown.parkingRevenue',
                          '$totalPrice'
                        ]
                      }
                    ]
                  },
                  0
                ]
              }
            }
          }
        },
        { $sort: { '_id.year': 1, '_id.month': 1, '_id.day': 1 } }
      ]),
      Booking.aggregate([
        {
          $match: {
            providerId,
            paymentStatus: 'paid',
            createdAt: { $gte: startOfToday }
          }
        },
        {
          $group: {
            _id: { hour: { $hour: '$createdAt' } },
            total: {
              $sum: {
                $cond: [
                  { $gt: [{ $ifNull: ['$financialBreakdown.vendorNetEarning', 0] }, 0] },
                  '$financialBreakdown.vendorNetEarning',
                  {
                    $cond: [
                      { $gt: [{ $ifNull: ['$financialBreakdown.parkingRevenue', 0] }, 0] },
                      '$financialBreakdown.parkingRevenue',
                      '$totalPrice'
                    ]
                  }
                ]
              }
            }
          }
        },
        { $sort: { '_id.hour': 1 } }
      ]),
      Booking.aggregate([
        {
          $match: {
            providerId,
            paymentStatus: 'paid',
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
            total: {
              $sum: {
                $cond: [
                  { $gt: [{ $ifNull: ['$financialBreakdown.vendorNetEarning', 0] }, 0] },
                  '$financialBreakdown.vendorNetEarning',
                  {
                    $cond: [
                      { $gt: [{ $ifNull: ['$financialBreakdown.parkingRevenue', 0] }, 0] },
                      '$financialBreakdown.parkingRevenue',
                      '$totalPrice'
                    ]
                  }
                ]
              }
            }
          }
        },
        { $sort: { '_id.year': 1, '_id.month': 1, '_id.day': 1 } }
      ])
    ]);

    const monthNamesList = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const dayNamesList = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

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
        revenue: record ? record.revenue : 0,
      };
    });

    const weeklyEarnings = Array.from({ length: 7 }).map((_, index) => {
      const date = new Date(sevenDaysAgo);
      date.setDate(sevenDaysAgo.getDate() + index);
      const year = date.getFullYear();
      const month = date.getMonth() + 1;
      const day = date.getDate();
      const record = weeklyEarningsRaw.find((row) =>
        row._id.year === year &&
        row._id.month === month &&
        row._id.day === day
      );
      return {
        _id: { year, month, day },
        name: `${date.getDate()} ${monthNamesList[month - 1]}`,
        dayOfWeek: dayNamesList[date.getDay()],
        total: record ? record.total : 0,
      };
    });

    const todayEarnings = Array.from({ length: 24 }).map((_, h) => {
      const record = todayEarningsRaw.find((row) => row._id.hour === h);
      return {
        hour: h,
        name: `${String(h).padStart(2, '0')}:00`,
        total: record ? record.total : 0,
      };
    });

    const activeBookings = bookingStats.active || 0;
    const overdueCount = bookingStats.overdue || 0;
    const cancelledCount = bookingStats.cancelled || 0;
    const cancellationRate = bookingStats.total > 0
      ? Number(((cancelledCount / bookingStats.total) * 100).toFixed(1))
      : 0;

    const avgSessionResult = await Booking.aggregate([
      {
        $match: {
          ...timeMatch,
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
          paymentStatus: 'paid',
          createdAt: { $gte: startOfCurrentMonth }
        }
      },
      {
        $group: {
          _id: null,
          total: {
            $sum: {
              $cond: [
                { $gt: [{ $ifNull: ['$financialBreakdown.vendorNetEarning', 0] }, 0] },
                '$financialBreakdown.vendorNetEarning',
                {
                  $cond: [
                    { $gt: [{ $ifNull: ['$financialBreakdown.parkingRevenue', 0] }, 0] },
                    '$financialBreakdown.parkingRevenue',
                    '$totalPrice'
                  ]
                }
              ]
            }
          }
        }
      }
    ]);
    const revenueLastMonthResult = await Booking.aggregate([
      {
        $match: {
          providerId,
          paymentStatus: 'paid',
          createdAt: { $gte: startOfLastMonth, $lte: endOfLastMonth }
        }
      },
      {
        $group: {
          _id: null,
          total: {
            $sum: {
              $cond: [
                { $gt: [{ $ifNull: ['$financialBreakdown.vendorNetEarning', 0] }, 0] },
                '$financialBreakdown.vendorNetEarning',
                {
                  $cond: [
                    { $gt: [{ $ifNull: ['$financialBreakdown.parkingRevenue', 0] }, 0] },
                    '$financialBreakdown.parkingRevenue',
                    '$totalPrice'
                  ]
                }
              ]
            }
          }
        }
      }
    ]);

    const revenueThisMonth = revenueThisMonthResult.length > 0 ? revenueThisMonthResult[0].total : 0;
    const revenueLastMonth = revenueLastMonthResult.length > 0 ? revenueLastMonthResult[0].total : 0;
    const revenueMoM = revenueLastMonth > 0
      ? Number((((revenueThisMonth - revenueLastMonth) / revenueLastMonth) * 100).toFixed(1))
      : null;

    const topSpacesRaw = await Booking.aggregate([
      {
        $match: {
          ...timeMatch,
          paymentStatus: 'paid'
        }
      },
      {
        $group: {
          _id: '$parkingSpace',
          revenue: { $sum: '$totalPrice' },
          vendorEarning: {
            $sum: {
              $cond: [
                { $gt: [{ $ifNull: ['$financialBreakdown.vendorNetEarning', 0] }, 0] },
                '$financialBreakdown.vendorNetEarning',
                {
                  $cond: [
                    { $gt: [{ $ifNull: ['$financialBreakdown.parkingRevenue', 0] }, 0] },
                    '$financialBreakdown.parkingRevenue',
                    { $subtract: ['$totalPrice', { $ifNull: ['$financialBreakdown.platformCommission', 0] }] }
                  ]
                }
              ]
            }
          },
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
          vendorEarning: 1,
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
      vendorEarning: item.vendorEarning !== undefined ? Number(item.vendorEarning.toFixed(2)) : undefined,
      bookings: item.bookings || 0,
    }));

    const spaces = await ParkingSpace.find({ owner: providerId, isDeleted: false }).select('title').lean();
    const spaceOptions = spaces.map((space) => ({
      parkingSpaceId: space._id.toString(),
      title: space.title || 'Unnamed space',
    }));

    const deepAnalytics = await computeDeepAnalytics(providerId, {
      timeframe: req.query.timeframe || '30d',
      spaceId: req.query.spaceId || 'all',
    });

    res.status(200).json({
      totalEarnings,
      totalSpaces,
      bookingStats,
      monthlyEarnings,
      weeklyEarnings,
      todayEarnings,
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
      deepAnalytics,
    });
  } catch (error) {
    logger.error('Error fetching provider stats:', error);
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

    const { timeframe = '30d' } = req.query;

    let startDate = null;
    if (timeframe === 'today') {
      startDate = new Date(now);
      startDate.setHours(0, 0, 0, 0);
    } else if (timeframe === '7d') {
      startDate = new Date(now);
      startDate.setDate(now.getDate() - 6);
      startDate.setHours(0, 0, 0, 0);
    } else if (timeframe === '30d') {
      startDate = new Date(now);
      startDate.setDate(now.getDate() - 29);
      startDate.setHours(0, 0, 0, 0);
    }

    const spaceTimeMatch = { providerId, parkingSpace: spaceId };
    if (startDate) {
      spaceTimeMatch.createdAt = { $gte: startDate };
    }

    const [bookingCountsRaw, earningsResult, avgSessionResult] = await Promise.all([
      Booking.aggregate([
        { $match: spaceTimeMatch },
        { $group: { _id: '$status', count: { $sum: 1 } } }
      ]),
      Booking.aggregate([
        {
          $match: {
            ...spaceTimeMatch,
            paymentStatus: 'paid'
          }
        },
        {
          $group: {
            _id: null,
            total: {
              $sum: {
                $cond: [
                  { $gt: [{ $ifNull: ['$financialBreakdown.vendorNetEarning', 0] }, 0] },
                  '$financialBreakdown.vendorNetEarning',
                  {
                    $cond: [
                      { $gt: [{ $ifNull: ['$financialBreakdown.parkingRevenue', 0] }, 0] },
                      '$financialBreakdown.parkingRevenue',
                      '$totalPrice'
                    ]
                  }
                ]
              }
            }
          }
        }
      ]),
      Booking.aggregate([
        {
          $match: {
            ...spaceTimeMatch,
            status: 'completed',
            startedAt: { $ne: null },
            sessionEndAt: { $ne: null }
          }
        },
        { $project: { durationMinutes: { $divide: [{ $subtract: ['$sessionEndAt', '$startedAt'] }, 1000 * 60] } } },
        { $group: { _id: null, avgDuration: { $avg: '$durationMinutes' } } }
      ])
    ]);

    const spaceBookingStats = bookingCountsRaw.reduce((acc, item) => {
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
    spaceBookingStats.total = Object.values(spaceBookingStats).reduce((sum, v) => sum + v, 0);

    const totalBookings = spaceBookingStats.total;
    const activeCount = spaceBookingStats.active;
    const overdueCountSpace = spaceBookingStats.overdue;
    const cancelledCount = spaceBookingStats.cancelled;
    const completedCount = spaceBookingStats.completed;
    const pendingCount = spaceBookingStats.pending;
    const cancellationRateSpace = totalBookings > 0 ? Number(((cancelledCount / totalBookings) * 100).toFixed(1)) : 0;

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

    const startOfSixMonthsAgo = new Date(now);
    startOfSixMonthsAgo.setMonth(startOfSixMonthsAgo.getMonth() - 5);
    startOfSixMonthsAgo.setDate(1);
    startOfSixMonthsAgo.setHours(0, 0, 0, 0);

    const sevenDaysAgoSpace = new Date(now);
    sevenDaysAgoSpace.setDate(now.getDate() - 6);
    sevenDaysAgoSpace.setHours(0, 0, 0, 0);

    const startOfTodaySpace = new Date(now);
    startOfTodaySpace.setHours(0, 0, 0, 0);

    const [monthlyRawSpace, weeklyRawSpace, todayRawSpace] = await Promise.all([
      Booking.aggregate([
        {
          $match: {
            providerId,
            parkingSpace: spaceId,
            paymentStatus: 'paid',
            createdAt: { $gte: startOfSixMonthsAgo }
          }
        },
        {
          $group: {
            _id: { year: { $year: '$createdAt' }, month: { $month: '$createdAt' } },
            total: {
              $sum: {
                $cond: [
                  { $gt: [{ $ifNull: ['$financialBreakdown.vendorNetEarning', 0] }, 0] },
                  '$financialBreakdown.vendorNetEarning',
                  {
                    $cond: [
                      { $gt: [{ $ifNull: ['$financialBreakdown.parkingRevenue', 0] }, 0] },
                      '$financialBreakdown.parkingRevenue',
                      '$totalPrice'
                    ]
                  }
                ]
              }
            }
          }
        },
        { $sort: { '_id.year': 1, '_id.month': 1 } }
      ]),
      Booking.aggregate([
        {
          $match: {
            providerId,
            parkingSpace: spaceId,
            paymentStatus: 'paid',
            createdAt: { $gte: sevenDaysAgoSpace }
          }
        },
        {
          $group: {
            _id: {
              year: { $year: '$createdAt' },
              month: { $month: '$createdAt' },
              day: { $dayOfMonth: '$createdAt' }
            },
            total: {
              $sum: {
                $cond: [
                  { $gt: [{ $ifNull: ['$financialBreakdown.vendorNetEarning', 0] }, 0] },
                  '$financialBreakdown.vendorNetEarning',
                  {
                    $cond: [
                      { $gt: [{ $ifNull: ['$financialBreakdown.parkingRevenue', 0] }, 0] },
                      '$financialBreakdown.parkingRevenue',
                      '$totalPrice'
                    ]
                  }
                ]
              }
            }
          }
        },
        { $sort: { '_id.year': 1, '_id.month': 1, '_id.day': 1 } }
      ]),
      Booking.aggregate([
        {
          $match: {
            providerId,
            parkingSpace: spaceId,
            paymentStatus: 'paid',
            createdAt: { $gte: startOfTodaySpace }
          }
        },
        {
          $group: {
            _id: { hour: { $hour: '$createdAt' } },
            total: {
              $sum: {
                $cond: [
                  { $gt: [{ $ifNull: ['$financialBreakdown.vendorNetEarning', 0] }, 0] },
                  '$financialBreakdown.vendorNetEarning',
                  {
                    $cond: [
                      { $gt: [{ $ifNull: ['$financialBreakdown.parkingRevenue', 0] }, 0] },
                      '$financialBreakdown.parkingRevenue',
                      '$totalPrice'
                    ]
                  }
                ]
              }
            }
          }
        },
        { $sort: { '_id.hour': 1 } }
      ])
    ]);

    const monthNamesList = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const dayNamesList = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

    const monthlyEarningsSpace = [];
    for (let i = 0; i < 6; i += 1) {
      const month = new Date(startOfSixMonthsAgo);
      month.setMonth(startOfSixMonthsAgo.getMonth() + i);
      const year = month.getFullYear();
      const monthIndex = month.getMonth() + 1;
      const record = monthlyRawSpace.find(
        (row) => row._id.year === year && row._id.month === monthIndex
      );
      monthlyEarningsSpace.push({
        _id: { year, month: monthIndex },
        total: record ? record.total : 0,
      });
    }

    const weeklyEarningsSpace = Array.from({ length: 7 }).map((_, index) => {
      const date = new Date(sevenDaysAgoSpace);
      date.setDate(sevenDaysAgoSpace.getDate() + index);
      const year = date.getFullYear();
      const month = date.getMonth() + 1;
      const day = date.getDate();
      const record = weeklyRawSpace.find((row) =>
        row._id.year === year &&
        row._id.month === month &&
        row._id.day === day
      );
      return {
        _id: { year, month, day },
        name: `${date.getDate()} ${monthNamesList[month - 1]}`,
        dayOfWeek: dayNamesList[date.getDay()],
        total: record ? record.total : 0,
      };
    });

    const todayEarningsSpace = Array.from({ length: 24 }).map((_, h) => {
      const record = todayRawSpace.find((row) => row._id.hour === h);
      return {
        hour: h,
        name: `${String(h).padStart(2, '0')}:00`,
        total: record ? record.total : 0,
      };
    });

    const deepAnalytics = await computeDeepAnalytics(providerId, {
      timeframe: req.query.timeframe || '30d',
      spaceId: spaceId.toString(),
    });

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
      monthlyEarnings: monthlyEarningsSpace,
      weeklyEarnings: weeklyEarningsSpace,
      todayEarnings: todayEarningsSpace,
      deepAnalytics,
    });
  } catch (error) {
    logger.error('Error fetching provider space stats:', error);
    res.status(500).json({ message: 'Server error fetching space statistics', error: error.message });
  }
};

export const getProviderDeepAnalytics = async (req, res) => {
  try {
    const providerId = new mongoose.Types.ObjectId(req.user._id);
    const { timeframe = '30d', spaceId = 'all' } = req.query;

    const analytics = await computeDeepAnalytics(providerId, { timeframe, spaceId });
    res.status(200).json(analytics);
  } catch (error) {
    logger.error('Error fetching provider deep analytics:', error);
    res.status(500).json({ message: 'Server error fetching deep analytics', error: error.message });
  }
};
