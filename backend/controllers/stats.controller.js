// server/controllers/stats.js
import Booking from '../models/Booking.js';
import ParkingSpace from '../models/ParkingSpace.js';
import mongoose from 'mongoose';
import Rating from '../models/Rating.js';
import { logger } from '../utils/logger.js';

/**
 * GET /api/stats/me
 * Returns aggregated stats for the authenticated user:
 * - buyerBookingsCount (bookings made by user)
 * - providerBookingsCount (bookings for spaces owned by user)
 * - spacesCount (spaces owned by user)
 * - earnings (sum of payment.amount for provider bookings with status paid/completed)
 * - bookingsByDate (last 7 days aggregated) [optional helpful for charts]
 */
// export const getMyStats = async (req, res) => {
//   try {
//     const uid = req.user._id;
//     const userObjectId = new mongoose.Types.ObjectId(uid);

//     // buyer bookings count
//     const buyerBookingsCount = await Booking.countDocuments({ user: userObjectId });

//     // provider: find parking spaces owned by user
//     const spacesCount = await ParkingSpace.countDocuments({ owner: userObjectId });

//     // provider bookings count: bookings for those parking spaces
//     // If there are no spaces, providerBookingsCount = 0
//     let providerBookingsCount = 0;
//     let earnings = 0;

//     if (spacesCount > 0) {
//       const spaces = await ParkingSpace.find({ owner: userObjectId }).select('_id');
//       const spaceIds = spaces.map((s) => s._id);

//       providerBookingsCount = await Booking.countDocuments({ parkingSpace: { $in: spaceIds } });

//       // earnings aggregation: sum payment.amount for bookings that are 'paid' or 'completed'
//       const earnAgg = await Booking.aggregate([
//         { $match: { parkingSpace: { $in: spaceIds }, status: { $in: ['paid', 'completed'] } } },
//         {
//           $group: {
//             _id: null,
//             total: { $sum: { $ifNull: ['$payment.amount', 0] } },
//           },
//         },
//       ]);

//       earnings = (earnAgg[0] && earnAgg[0].total) || 0;
//     }

//     // optional: bookings by date (last 7 days) for provider (useful for chart)
//     const sevenDaysAgo = new Date();
//     sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 6); // include today -> 7 days
//     const bookingsByDate = await Booking.aggregate([
//       { $match: { providerId: userObjectId, createdAt: { $gte: new Date(sevenDaysAgo.setHours(0, 0, 0, 0)) } } },
//       {
//         $group: {
//           _id: {
//             $dateToString: { format: "%Y-%m-%d", date: "$createdAt" }
//           },
//           count: { $sum: 1 }
//         }
//       },
//       { $sort: { _id: 1 } }
//     ]);

//     // Normalize bookingsByDate to include any missing dates in the 7-day window (optional convenience)
//     const dateMap = {};
//     bookingsByDate.forEach(b => { dateMap[b._id] = b.count; });
//     const normalized = [];
//     for (let i = 6; i >= 0; i--) {
//       const d = new Date();
//       d.setDate(d.getDate() - i);
//       const key = d.toISOString().slice(0, 10);
//       normalized.push({ date: key, count: dateMap[key] || 0 });
//     }

//     return res.json({
//       buyerBookingsCount,
//       providerBookingsCount,
//       spacesCount,
//       earnings,
//       bookingsByDate: normalized,
//     });
//   } catch (err) {
//     logger.error("getMyStats error:", err);
//     return res.status(500).json({ message: "Server error", error: err.message });
//   }
// };




export const getMyStats = async (req, res) => {
  try {
    const userId = new mongoose.Types.ObjectId(req.user._id);

    // =========================
    // 1. BUYER STATS
    // =========================
    const buyerStats = await Booking.aggregate([
      { $match: { user: userId } },
      {
        $group: {
          _id: null,
          totalBookings: { $sum: 1 },

          cancelledBookings: {
            $sum: {
              $cond: [{ $eq: ["$status", "cancelled"] }, 1, 0],
            },
          },

          paidBookings: {
            $sum: {
              $cond: [{ $eq: ["$paymentStatus", "paid"] }, 1, 0],
            },
          },
        },
      },
    ]);

    // =========================
    // 2. PROVIDER STATS
    // =========================
    const spaces = await ParkingSpace.find({ owner: userId }).select("_id");
    const spaceIds = spaces.map((s) => s._id);

    let providerStats = {
      totalBookings: 0,
      cancelledBookings: 0,
      paidBookings: 0,
      earnings: 0,
    };

    if (spaceIds.length > 0) {
      const providerAgg = await Booking.aggregate([
        { $match: { parkingSpace: { $in: spaceIds } } },
        {
          $group: {
            _id: null,

            totalBookings: { $sum: 1 },

            cancelledBookings: {
              $sum: {
                $cond: [{ $eq: ["$status", "cancelled"] }, 1, 0],
              },
            },

            paidBookings: {
              $sum: {
                $cond: [{ $eq: ["$paymentStatus", "paid"] }, 1, 0],
              },
            },

            earnings: {
              $sum: {
                $cond: [
                  { $eq: ["$paymentStatus", "paid"] },
                  { $ifNull: ["$totalPrice", 0] },
                  0,
                ],
              },
            },
          },
        },
      ]);

      if (providerAgg.length > 0) {
        providerStats = providerAgg[0];
      }
    }

    // =========================
    // 3. RATINGS (FIXED)
    // =========================

    let ratingStats = {
      avgRatingReceived: 0,
      totalReceived: 0,
      totalGiven: 0,
    };

    // ratings received (direct + via parking space)
    const ratingAgg = await Rating.aggregate([
      {
        $match: {
          $or: [
            { toUser: userId },
            { parkingSpace: { $in: spaceIds } },
          ],
        },
      },
      {
        $group: {
          _id: null,
          avgRatingReceived: { $avg: "$score" },
          totalReceived: { $sum: 1 },
        },
      },
    ]);

    if (ratingAgg.length > 0) {
      ratingStats.avgRatingReceived =
        ratingAgg[0].avgRatingReceived || 0;
      ratingStats.totalReceived =
        ratingAgg[0].totalReceived || 0;
    }

    // ratings given
    const givenAgg = await Rating.aggregate([
      { $match: { fromUser: userId } },
      {
        $group: {
          _id: null,
          totalGiven: { $sum: 1 },
        },
      },
    ]);

    ratingStats.totalGiven = givenAgg[0]?.totalGiven || 0;

    // =========================
    // FINAL RESPONSE
    // =========================

    return res.json({
      buyer: {
        totalBookings: buyerStats[0]?.totalBookings || 0,
        cancelledBookings: buyerStats[0]?.cancelledBookings || 0,
        paidBookings: buyerStats[0]?.paidBookings || 0,
      },

      provider: {
        spacesCount: spaceIds.length,
        totalBookings: providerStats.totalBookings || 0,
        cancelledBookings: providerStats.cancelledBookings || 0,
        paidBookings: providerStats.paidBookings || 0,
        earnings: providerStats.earnings || 0,
      },

      ratings: {
        average: Number(ratingStats.avgRatingReceived?.toFixed(1)) || 0,
        totalReceived: ratingStats.totalReceived || 0,
        totalGiven: ratingStats.totalGiven || 0,
      },
    });
  } catch (error) {
    logger.error("getMyStats error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to fetch stats",
      error: error.message,
    });
  }
};