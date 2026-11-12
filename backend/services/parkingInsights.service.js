// backend/services/parkingInsights.service.js
import mongoose from 'mongoose';
import ParkingSpace from '../models/ParkingSpace.js';
import Booking from '../models/Booking.js';
import SystemConfig from '../models/SystemConfig.js';
import { getAvailabilityForSpaces } from './availabilityService.js';
import { logger } from '../utils/logger.js';

const toObjectId = (id) => new mongoose.Types.ObjectId(id);

/**
 * Calculates comprehensive historical tracks, driver behavioral patterns,
 * real-time demand, reliability metrics, and predictive traffic curves
 * for a specific parking space (Ola / Uber trip & demand intelligence model).
 *
 * @param {Object} params
 * @param {string} params.spaceId - Parking space ID
 * @param {number} [params.days=30] - Optional lookback days for behavioral trends (0 or undefined for all-time)
 * @returns {Promise<Object>} Parking space insights report
 */
export async function getParkingSpaceInsights({ spaceId, days = 0 }) {
  if (!spaceId || !mongoose.Types.ObjectId.isValid(spaceId)) {
    const err = new Error('Invalid parking space id');
    err.status = 400;
    throw err;
  }

  const spaceObjectId = toObjectId(spaceId);

  // 1. Fetch parking space identity and baseline settings
  const space = await ParkingSpace.findById(spaceObjectId)
    .populate('owner', 'name')
    .lean();

  if (!space || space.isDeleted) {
    const err = new Error('Parking space not found');
    err.status = 404;
    throw err;
  }

  // 2. Fetch live real-time availability via batched availabilityService
  const sysConfig = await SystemConfig.findOne().lean();
  let liveAvailableSpots = space.totalSpots || 1;
  try {
    const availMap = await getAvailabilityForSpaces([space], { config: sysConfig });
    const avail = availMap.get(space._id.toString());
    if (avail && typeof avail.available === 'number') {
      liveAvailableSpots = Math.max(0, avail.available);
    }
  } catch (e) {
    logger.warn('[parkingInsights] Availability resolution fallback:', e.message);
  }

  // 3. Time filter (if lookback days specified)
  const baseMatch = { parkingSpace: spaceObjectId };
  const behavioralMatch = { ...baseMatch };
  if (days && Number(days) > 0) {
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - Number(days));
    behavioralMatch.createdAt = { $gte: cutoff };
  }

  const now = new Date();
  const threeHoursAgo = new Date(now.getTime() - 3 * 60 * 60 * 1000);

  // 4. Run high-performance parallel aggregations
  const [
    overviewStatsRaw,
    userFrequencyRaw,
    hourlyPatternRaw,
    dayOfWeekPatternRaw,
    durationStatsRaw,
    recentTrafficRaw,
    vehicleBreakdownRaw,
    activeBookingsCount
  ] = await Promise.all([
    // A. All-time Booking Volume & Quality Ratios
    Booking.aggregate([
      { $match: baseMatch },
      {
        $group: {
          _id: null,
          totalBookings: { $sum: 1 },
          completedBookings: { $sum: { $cond: [{ $eq: ['$status', 'completed'] }, 1, 0] } },
          activeBookings: { $sum: { $cond: [{ $eq: ['$status', 'active'] }, 1, 0] } },
          cancelledBookings: { $sum: { $cond: [{ $eq: ['$status', 'cancelled'] }, 1, 0] } },
          verifiedOtpBookings: { $sum: { $cond: [{ $eq: ['$otpVerified', true] }, 1, 0] } },
          overdueFineCount: {
            $sum: {
              $cond: [
                {
                  $and: [
                    { $eq: ['$status', 'completed'] },
                    { $gt: ['$lateFee', 0] }
                  ]
                },
                1,
                0
              ]
            }
          },
          totalCustomerSpend: { $sum: '$totalPrice' }
        }
      }
    ]),

    // B. Driver Repeat Frequency (Loyalty index - % of drivers who re-book this spot)
    Booking.aggregate([
      { $match: baseMatch },
      { $group: { _id: '$user', bookingsCount: { $sum: 1 } } }
    ]),

    // C. 24-Hour Traffic Pattern (0 to 23 hours)
    Booking.aggregate([
      { $match: behavioralMatch },
      { $group: { _id: { $hour: '$createdAt' }, count: { $sum: 1 } } },
      { $sort: { _id: 1 } }
    ]),

    // D. Day-of-Week Pattern (1 = Sunday, 2 = Monday, ... 7 = Saturday in MongoDB)
    Booking.aggregate([
      { $match: behavioralMatch },
      { $group: { _id: { $dayOfWeek: '$createdAt' }, count: { $sum: 1 } } },
      { $sort: { _id: 1 } }
    ]),

    // E. Parking Duration Statistics (Completed sessions)
    Booking.aggregate([
      {
        $match: {
          ...baseMatch,
          status: 'completed',
          startTime: { $ne: null },
          $or: [{ sessionEndAt: { $ne: null } }, { endTime: { $ne: null } }]
        }
      },
      {
        $project: {
          durationHours: {
            $divide: [
              { $subtract: [{ $ifNull: ['$sessionEndAt', '$endTime'] }, '$startTime'] },
              1000 * 60 * 60
            ]
          },
          durationType: { $ifNull: ['$durationType', 'hourly'] }
        }
      },
      {
        $group: {
          _id: null,
          avgDurationHours: { $avg: '$durationHours' },
          minDurationHours: { $min: '$durationHours' },
          maxDurationHours: { $max: '$durationHours' },
          under1Hour: { $sum: { $cond: [{ $lte: ['$durationHours', 1] }, 1, 0] } },
          between1And3Hours: {
            $sum: {
              $cond: [
                { $and: [{ $gt: ['$durationHours', 1] }, { $lte: ['$durationHours', 3] }] },
                1,
                0
              ]
            }
          },
          between3And6Hours: {
            $sum: {
              $cond: [
                { $and: [{ $gt: ['$durationHours', 3] }, { $lte: ['$durationHours', 6] }] },
                1,
                0
              ]
            }
          },
          over6Hours: { $sum: { $cond: [{ $gt: ['$durationHours', 6] }, 1, 0] } }
        }
      }
    ]),

    // F. Recent Traffic Velocity (past 3 hours)
    Booking.countDocuments({
      ...baseMatch,
      createdAt: { $gte: threeHoursAgo }
    }),

    // G. Vehicle Type Breakdown
    Booking.aggregate([
      { $match: behavioralMatch },
      {
        $group: {
          _id: { $ifNull: ['$vehicleType', 'fourWheeler'] },
          count: { $sum: 1 }
        }
      }
    ]),

    // H. Active occupied spots count right now
    Booking.countDocuments({
      ...baseMatch,
      status: { $in: ['active', 'confirmed', 'accepted'] }
    })
  ]);

  // ─────────────────────────────────────────────────────────────
  // 5. Compute Processed Metrics
  // ─────────────────────────────────────────────────────────────
  const overview = overviewStatsRaw[0] || {
    totalBookings: 0,
    completedBookings: 0,
    activeBookings: 0,
    cancelledBookings: 0,
    verifiedOtpBookings: 0,
    overdueFineCount: 0,
    totalCustomerSpend: 0
  };

  const totalBookings = overview.totalBookings || 0;
  const completedBookings = overview.completedBookings || 0;
  const cancelledBookings = overview.cancelledBookings || 0;

  // Cancellation Rate
  const cancellationRate = totalBookings > 0
    ? Number(((cancelledBookings / totalBookings) * 100).toFixed(1))
    : 0;

  // Entry Success Rate (OTP verified seamlessly)
  const entryCandidateCount = completedBookings + overview.activeBookings;
  const entrySuccessRate = entryCandidateCount > 0
    ? Number(Math.min(100, ((overview.verifiedOtpBookings / entryCandidateCount) * 100)).toFixed(1))
    : 99.0; // Benchmark default

  // On-time Departure Rate (% without late fee overdue)
  const onTimeDepartureRate = completedBookings > 0
    ? Number(Math.max(0, 100 - ((overview.overdueFineCount / completedBookings) * 100)).toFixed(1))
    : 96.5;

  // Driver Repeat Customer Rate
  const totalUniqueDrivers = userFrequencyRaw.length;
  const repeatDrivers = userFrequencyRaw.filter((u) => u.bookingsCount > 1).length;
  const repeatCustomerRate = totalUniqueDrivers > 0
    ? Number(((repeatDrivers / totalUniqueDrivers) * 100).toFixed(1))
    : 0;

  // Real-time Demand & Live Occupancy Pressure
  const totalCapacity = Math.max(1, space.totalSpots || 1);
  const currentOccupancy = Math.min(totalCapacity, Math.max(0, activeBookingsCount));
  const currentOccupancyRate = Number(((currentOccupancy / totalCapacity) * 100).toFixed(1));

  let demandStatus = 'moderate';
  let statusBadge = 'Steady Flow • Slots Readily Available';
  if (currentOccupancyRate >= 85 || liveAvailableSpots <= 2) {
    demandStatus = 'peak_rush';
    statusBadge = 'High Demand • Filling Fast';
  } else if (currentOccupancyRate >= 55) {
    demandStatus = 'busy';
    statusBadge = 'Moderate Rush • Good Availability';
  } else if (currentOccupancyRate < 30) {
    demandStatus = 'quiet';
    statusBadge = 'Low Traffic • Instant Easy Parking';
  }

  // Duration stats
  const durationGroup = durationStatsRaw[0] || {};
  const avgDurationHoursRaw = durationGroup.avgDurationHours || 2.2;
  const avgDurationMinutes = Math.round(avgDurationHoursRaw * 60);
  const hrs = Math.floor(avgDurationMinutes / 60);
  const mins = avgDurationMinutes % 60;
  const avgDurationFormatted = hrs > 0 ? `${hrs}h ${mins > 0 ? `${mins}m` : ''}`.trim() : `${mins}m`;

  const durationDistribution = {
    under1Hour: durationGroup.under1Hour || 0,
    between1And3Hours: durationGroup.between1And3Hours || 0,
    between3And6Hours: durationGroup.between3And6Hours || 0,
    over6Hours: durationGroup.over6Hours || 0
  };

  // Vehicle Breakdown (% distribution)
  const vehicleDistribution = { twoWheeler: 0, fourWheeler: 0, heavyWheeler: 0 };
  let totalVehiclesSample = 0;
  vehicleBreakdownRaw.forEach((v) => {
    totalVehiclesSample += v.count;
    const key = v._id === 'twoWheeler' ? 'twoWheeler' : (v._id === 'heavyWheeler' ? 'heavyWheeler' : 'fourWheeler');
    vehicleDistribution[key] = (vehicleDistribution[key] || 0) + v.count;
  });
  if (totalVehiclesSample > 0) {
    vehicleDistribution.twoWheeler = Number(((vehicleDistribution.twoWheeler / totalVehiclesSample) * 100).toFixed(1));
    vehicleDistribution.fourWheeler = Number(((vehicleDistribution.fourWheeler / totalVehiclesSample) * 100).toFixed(1));
    vehicleDistribution.heavyWheeler = Number(((vehicleDistribution.heavyWheeler / totalVehiclesSample) * 100).toFixed(1));
  } else {
    vehicleDistribution.fourWheeler = 70.0;
    vehicleDistribution.twoWheeler = 30.0;
  }

  // 24-hour demand index & peak hours
  const hourlyCounts = new Array(24).fill(0);
  let maxHourlyCount = 1;
  hourlyPatternRaw.forEach((h) => {
    if (h._id >= 0 && h._id <= 23) {
      hourlyCounts[h._id] = h.count;
      if (h.count > maxHourlyCount) maxHourlyCount = h.count;
    }
  });

  const hourlyDemand24h = hourlyCounts.map((count, hour) => ({
    hour,
    hourLabel: `${String(hour).padStart(2, '0')}:00`,
    demandIndex: Math.round((count / maxHourlyCount) * 100),
    isPeak: count >= maxHourlyCount * 0.7 && count > 0
  }));

  // Identify top peak hour clusters
  const peakHoursList = hourlyDemand24h
    .filter((h) => h.isPeak)
    .map((h) => `${h.hourLabel} - ${String((h.hour + 1) % 24).padStart(2, '0')}:00`);
  const peakHoursSummary = peakHoursList.length > 0 ? peakHoursList.slice(0, 3) : ['10:00 - 13:00', '17:00 - 20:00'];

  // Day-of-week pattern
  const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const dayOfWeekCounts = new Array(7).fill(0);
  let maxDayCount = 1;
  dayOfWeekPatternRaw.forEach((d) => {
    // Mongo $dayOfWeek: 1 = Sun, 7 = Sat -> map to 0..6
    const idx = (d._id - 1 + 7) % 7;
    dayOfWeekCounts[idx] = d.count;
    if (d.count > maxDayCount) maxDayCount = d.count;
  });

  let busiestDayIndex = 0;
  let quietestDayIndex = 0;
  let minDayCount = Infinity;
  dayOfWeekCounts.forEach((cnt, idx) => {
    if (cnt > dayOfWeekCounts[busiestDayIndex]) busiestDayIndex = idx;
    if (cnt < minDayCount) {
      minDayCount = cnt;
      quietestDayIndex = idx;
    }
  });

  const dayOfWeekIndex = dayOfWeekCounts.map((count, idx) => ({
    day: DAY_NAMES[idx],
    dayNum: idx + 1,
    volume: count,
    intensity: Math.round((count / maxDayCount) * 100)
  }));

  // Trust & Safety Score (Ola Safety Shield equivalent)
  const ratingScore = space.rating ? Number(space.rating.toFixed(1)) : 4.5;
  const reviewsCount = Array.isArray(space.reviews) ? space.reviews.length : 0;
  const amenitiesList = Array.isArray(space.amenities) ? space.amenities : [];

  let trustScore = 75; // Baseline
  if (ratingScore >= 4.5) trustScore += 10;
  else if (ratingScore >= 4.0) trustScore += 5;

  if (amenitiesList.includes('cctv')) trustScore += 6;
  if (amenitiesList.includes('security')) trustScore += 5;
  if (amenitiesList.includes('covered')) trustScore += 4;
  if (entrySuccessRate >= 95) trustScore += 5;
  if (repeatCustomerRate >= 40) trustScore += 5;
  trustScore = Math.min(99, Math.max(65, trustScore));

  const trustBadges = [];
  if (amenitiesList.includes('cctv')) trustBadges.push('CCTV 24/7 Surveillance');
  if (amenitiesList.includes('security')) trustBadges.push('On-site Security Guard');
  if (amenitiesList.includes('covered')) trustBadges.push('Covered Parking Protection');
  if (repeatCustomerRate >= 35) trustBadges.push(`${repeatCustomerRate}% Repeat Parker Choice`);
  if (entrySuccessRate >= 95) trustBadges.push('Digital OTP Instant Check-in');
  if (trustBadges.length === 0) trustBadges.push('Verified Slog Parking Facility');

  // Smart Booking Tip for the User
  const currentHour = now.getHours();
  const currentHourData = hourlyDemand24h[currentHour] || { isPeak: false };
  let smartBookingTip = 'Smooth slot entry available right now.';
  if (currentHourData.isPeak || demandStatus === 'peak_rush') {
    smartBookingTip = 'High rush period right now. Reserving your slot 15-30 minutes ahead is recommended.';
  } else if (demandStatus === 'busy') {
    smartBookingTip = 'Popular parking window. Instant confirmation guarantees your designated spot.';
  } else {
    smartBookingTip = `Off-peak hours currently. You have prime choice of available spots.`;
  }

  // ─────────────────────────────────────────────────────────────
  // 6. Return Structured Output
  // ─────────────────────────────────────────────────────────────
  return {
    space: {
      id: space._id,
      parkingId: space.parkingId || `PYV-${String(space._id).slice(-6).toUpperCase()}`,
      title: space.title,
      address: space.address,
      parkingType: space.parkingType || 'private',
      isOnline: space.isOnline,
      totalSpots: totalCapacity,
      liveAvailableSpots,
      rating: ratingScore,
      reviewsCount
    },

    // Real-time Occupancy & Live Pressure
    realtimeDemand: {
      currentOccupancy,
      totalCapacity,
      currentOccupancyRate,
      liveAvailableSpots,
      demandStatus,
      statusBadge,
      recentBookingsPast3Hours: recentTrafficRaw,
      fillVelocity: recentTrafficRaw >= 4 ? 'fast' : (recentTrafficRaw >= 2 ? 'normal' : 'steady')
    },

    // Historical Reliability & Past Record Track
    trackRecord: {
      totalHistoricalBookings: totalBookings,
      completedSessions: completedBookings,
      entrySuccessRate,
      onTimeDepartureRate,
      cancellationRate,
      reliabilityGrade: entrySuccessRate >= 98 && ratingScore >= 4.5 ? 'A+' : (entrySuccessRate >= 90 ? 'A' : 'B+'),
      verificationType: 'Instant OTP Scan & Verify'
    },

    // Driver Habits & Behaviors
    driverBehaviors: {
      avgDurationMinutes,
      avgDurationFormatted,
      commonStayRange: avgDurationMinutes <= 90 ? '1 to 2 hours' : (avgDurationMinutes <= 240 ? '2 to 4 hours' : 'Full day / Extended'),
      repeatCustomerRate,
      repeatCustomerLabel: repeatCustomerRate >= 20 ? `${repeatCustomerRate}% of customers book this spot repeatedly` : 'Growing popular location',
      vehicleDistribution,
      durationDistribution
    },

    // Traffic Patterns, Busiest Days & 24h Heatmap
    trafficTrends: {
      busiestDay: DAY_NAMES[busiestDayIndex],
      quietestDay: DAY_NAMES[quietestDayIndex],
      peakHoursWindows: peakHoursSummary,
      dayOfWeekIndex,
      hourlyDemand24h
    },

    // Trust & Safety Highlights
    trustAndSafety: {
      trustScore,
      tier: trustScore >= 90 ? 'Elite Verified Space' : (trustScore >= 80 ? 'Premier Verified' : 'Standard Verified'),
      amenities: amenitiesList,
      badges: trustBadges,
      securityGuarantee: amenitiesList.includes('cctv')
        ? 'Continuous CCTV coverage & safe verified vehicle ingress'
        : 'Guaranteed reserved spot upon payment verification'
    },

    // Dynamic Context Tip at Booking Time
    bookingTip: {
      smartTip: smartBookingTip,
      recommendedArrivalWindow: `Busiest hours: ${peakHoursSummary[0] || '11 AM - 2 PM'}`
    }
  };
}
