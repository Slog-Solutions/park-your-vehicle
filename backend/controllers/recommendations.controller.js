// import Booking from '../models/Booking.js';
// import ParkingSpace from '../models/ParkingSpace.js';
// import Rating from '../models/Rating.js';
// const formatAddress = (address = {}) => {
//   if (!address) return null;

//   // if address stored as string
//   if (typeof address === 'string') return address;

//   const parts = [
//     address.street,
//     address.city,
//     address.state,
//     address.zipCode,
//     address.country,
//   ].filter(Boolean);

//   return parts.length ? parts.join(', ') : null;
// };

// const buildRecommendations = async (bookings) => {
//   const parkingGroups = new Map();
//   let mostRecentBooking = null;

//   for (const booking of bookings) {
//     const parking = booking.parkingSpace;
//     if (!parking) continue;

//     const ratings = await Rating.find({
//       parkingSpace: parking._id,
//     });

//     const averageRating =
//       ratings.length > 0
//         ? Number(
//             (
//               ratings.reduce(
//                 (sum, r) => sum + (r.score || 0),
//                 0
//               ) / ratings.length
//             ).toFixed(1)
//           )
//         : 0;

//     const key = parking._id.toString();
//     const entry = parkingGroups.get(key) || {
//       parkingSpaceId: parking._id.toString(),
//       title: parking.title || 'Parking space',
//       address: formatAddress(parking.address),
//       count: 0,
//       lastBookedAt: null,
//       lastBookingId: null,
//       rating: averageRating,
//       ratingsCount: ratings.length,
//       lastPricePaid: 0,
//     };

//     entry.count += 1;

//     if (
//       !entry.lastBookedAt ||
//       booking.createdAt > entry.lastBookedAt
//     ) {
//       entry.lastBookedAt = booking.createdAt;
//       entry.lastBookingId = booking._id.toString();
//       entry.lastPricePaid = booking.totalPrice || 0;
//     }

//     parkingGroups.set(key, entry);

//     if (
//       !mostRecentBooking ||
//       booking.createdAt > mostRecentBooking.createdAt
//     ) {
//       mostRecentBooking = booking;
//     }
//   }

//   const sortedRecommendations = [...parkingGroups.values()]
//     .sort(
//       (a, b) =>
//         b.count - a.count ||
//         new Date(b.lastBookedAt) -
//           new Date(a.lastBookedAt)
//     )
//     .map((entry) => ({
//       ...entry,
// recommendationText:
//   entry.count > 1
//     ? `You’ve parked at ${entry.title} ${entry.count} times. Rebook your preferred parking spot for a faster and seamless experience.`
//     : `You recently parked at ${entry.title}. Reserve your spot again for a smooth parking experience.`,
//     }))
//     .slice(0, 5);

//   return { sortedRecommendations, mostRecentBooking };
// };

// export const getUserRecommendations = async (req, res) => {
//   try {
//     const userId = req.user._id;
//     const lat = parseFloat(req.query.lat);
//     const lng = parseFloat(req.query.lng);
//     const radius = parseInt(req.query.radius, 10) || 5000;
//     const hasLocation =
//       Number.isFinite(lat) && Number.isFinite(lng);

//     let nearbyParkingIds = [];
//     if (hasLocation) {
//       const nearbySpaces = await ParkingSpace.find({
//         location: {
//           $nearSphere: {
//             $geometry: {
//               type: 'Point',
//               coordinates: [lng, lat],
//             },
//             $maxDistance: radius,
//           },
//         },
//       })
//         .select('_id')
//         .lean();

//       nearbyParkingIds = nearbySpaces.map((space) => space._id);
//     }

//     const completedBookings = await Booking.find({
//       user: userId,
//       paymentStatus: 'paid',
//       status: 'completed',
//       startedAt: { $exists: true, $ne: null },
//       completedAt: { $exists: true, $ne: null },
//     })
//       .populate(
//         'parkingSpace',
//         'title address city state zipCode'
//       )
//       .sort('-createdAt');

//     if (!completedBookings.length) {
//       return res.status(200).json({
//         message: 'No completed bookings available for recommendations yet.',
//         recommendations: [],
//         lastCompletedBooking: null,
//         locationRecommendations: [],
//       });
//     }

//     const { sortedRecommendations, mostRecentBooking } =
//       await buildRecommendations(completedBookings);

//     let locationRecommendations = [];
//     if (hasLocation && nearbyParkingIds.length) {
//       const nearbyLocationBookings = await Booking.find({
//         user: userId,
//         paymentStatus: 'paid',
//         status: 'completed',
//         startedAt: { $exists: true, $ne: null },
//         completedAt: { $exists: true, $ne: null },
//         parkingSpace: { $in: nearbyParkingIds },
//       })
//         .populate(
//           'parkingSpace',
//           'title address city state zipCode'
//         )
//         .sort('-createdAt');

//       if (nearbyLocationBookings.length) {
//         const result = await buildRecommendations(nearbyLocationBookings);
//         locationRecommendations =
// locationRecommendations =
//   result.sortedRecommendations.length > 0
//     ? result.sortedRecommendations
//         .sort(
//           (a, b) =>
//             b.count - a.count ||
//             new Date(b.lastBookedAt) -
//               new Date(a.lastBookedAt)
//         )
//         .map((item, index) => ({
//           ...item,

//           recommendationPriority: index + 1,

//           recommendationType:
//             item.count > 1
//               ? 'frequent'
//               : 'recent',

//           recommendationText:
//             item.count > 1
//               ? `You frequently park at ${item.title} near your current location. You've booked here ${item.count} times. Rebook now for a faster and seamless parking experience.`
//               : `You recently parked at ${item.title} near your current location. Reserve your parking spot again for quick and convenient access.`,
//         }))
//     : [];
//       }
//     }

//     const latestParkingRecommendation =
//       sortedRecommendations.find(
//         (r) =>
//           r.parkingSpaceId ===
//           mostRecentBooking.parkingSpace?._id?.toString()
//       );

//     // Final response

//     const finalRecommendations = hasLocation
//   ? locationRecommendations.length > 0
//     ? locationRecommendations.slice(0, 1)
//     : []
//   : sortedRecommendations;
//     const response = {
//   message:
//     hasLocation &&
//     locationRecommendations.length === 0
//       ? 'No parking history found near your current location.'
//       : 'Parking recommendations fetched successfully.',

//   recommendations: finalRecommendations,

//   locationRecommendations,

//       lastCompletedBooking: mostRecentBooking
//         ? {
//             bookingId:
//               mostRecentBooking._id.toString(),

//             parkingSpaceId:
//               mostRecentBooking.parkingSpace?._id?.toString() ||
//               null,

//             title:
//               mostRecentBooking.parkingSpace?.title ||
//               'Parking space',

//             address: formatAddress(
//               mostRecentBooking.parkingSpace?.address
//             ),

//             startTime: mostRecentBooking.startTime,

//             endTime: mostRecentBooking.endTime,

//             completedAt:
//               mostRecentBooking.completedAt ||
//               mostRecentBooking.updatedAt ||
//               mostRecentBooking.createdAt,

//             totalPrice:
//               mostRecentBooking.totalPrice || 0,

//             rating:
//               latestParkingRecommendation?.rating || 0,

//             ratingsCount:
//               latestParkingRecommendation?.ratingsCount || 0,

//             recommendationText:
//               'Book again at the parking you used most recently.',
//           }
//         : null,
//     };

//     return res.status(200).json(response);
//   } catch (error) {
//     logger.error(
//       'getUserRecommendations error',
//       error
//     );

//     return res.status(500).json({
//       message: 'Failed to load recommendations',
//       error: error.message,
//     });
//   }
// };


import Booking from '../models/Booking.js';
import ParkingSpace from '../models/ParkingSpace.js';
import Rating from '../models/Rating.js';
import { logger } from '../utils/logger.js';

const formatAddress = (address = {}) => {
  if (!address) return null;

  // if address stored as string
  if (typeof address === 'string') return address;

  const parts = [
    address.street,
    address.city,
    address.state,
    address.zipCode,
    address.country,
  ].filter(Boolean);

  return parts.length ? parts.join(', ') : null;
};

const buildRecommendations = async (bookings) => {
  const parkingGroups = new Map();
  let mostRecentBooking = null;

  for (const booking of bookings) {
    const parking = booking.parkingSpace;

    if (!parking) continue;

    // ratings
    const ratings = await Rating.find({
      parkingSpace: parking._id,
    });

    const averageRating =
      ratings.length > 0
        ? Number(
            (
              ratings.reduce(
                (sum, r) => sum + (r.score || 0),
                0
              ) / ratings.length
            ).toFixed(1)
          )
        : 0;

    const key = parking._id.toString();

    const entry = parkingGroups.get(key) || {
      parkingSpaceId: parking._id.toString(),

      title: parking.title || 'Parking Space',

      address: formatAddress(parking.address),

      count: 0,

      lastBookedAt: null,

      lastBookingId: null,

      rating: averageRating,

      ratingsCount: ratings.length,

      lastPricePaid: 0,
    };

    // booking count
    entry.count += 1;

    // latest booking
    if (
      !entry.lastBookedAt ||
      booking.createdAt > entry.lastBookedAt
    ) {
      entry.lastBookedAt = booking.createdAt;

      entry.lastBookingId =
        booking._id.toString();

      entry.lastPricePaid =
        booking.totalPrice || 0;
    }

    parkingGroups.set(key, entry);

    // overall latest booking
    if (
      !mostRecentBooking ||
      booking.createdAt >
        mostRecentBooking.createdAt
    ) {
      mostRecentBooking = booking;
    }
  }

  // sort by:
  // 1. max booked
  // 2. latest booking
  const sortedRecommendations = [
    ...parkingGroups.values(),
  ]
    .sort(
      (a, b) =>
        b.count - a.count ||
        new Date(b.lastBookedAt) -
          new Date(a.lastBookedAt)
    )
    .map((entry) => ({
      ...entry,

      recommendationType:
        entry.count > 1
          ? 'frequent'
          : 'recent',

      recommendationText:
        entry.count > 1
          ? `You frequently park at ${entry.title}. You've booked here ${entry.count} times. Rebook now for a faster and seamless parking experience.`
          : `You recently parked at ${entry.title}. Reserve your spot again for a smooth and convenient parking experience.`,
    }));

  return {
    sortedRecommendations,
    mostRecentBooking,
  };
};

export const getUserRecommendations = async (
  req,
  res
) => {
  try {
    const userId = req.user._id;

    // location params
    const lat = parseFloat(req.query.lat);

    const lng = parseFloat(req.query.lng);

    const radius =
      parseInt(req.query.radius, 10) ||
      5000;

    const hasLocation =
      Number.isFinite(lat) &&
      Number.isFinite(lng);

    // base booking query
    const bookingQuery = {
      user: userId,

      paymentStatus: 'paid',

      status: 'completed',

      startedAt: {
        $exists: true,
        $ne: null,
      },

      completedAt: {
        $exists: true,
        $ne: null,
      },
    };

    // =====================================================
    // LOCATION BASED RECOMMENDATION
    // =====================================================

    if (hasLocation) {
      // nearby parking spaces
      const nearbySpaces =
        await ParkingSpace.find({
          location: {
            $nearSphere: {
              $geometry: {
                type: 'Point',
                coordinates: [lng, lat],
              },

              $maxDistance: radius,
            },
          },
        })
          .select('_id')
          .lean();

      const nearbyParkingIds =
        nearbySpaces.map(
          (space) => space._id
        );

      // no nearby parking
      if (!nearbyParkingIds.length) {
        return res.status(200).json({
          message:
            'No nearby parking spaces found for your current location.',

          recommendation: null,
        });
      }

      // nearby booking history
      const nearbyBookings =
        await Booking.find({
          ...bookingQuery,

          parkingSpace: {
            $in: nearbyParkingIds,
          },
        })
.populate({
  path: 'parkingSpace',
  select:
    'title address city state zipCode status',
  match: {
    status: {
      $in: ['submitted', 'active'],
    },
  },
})
          .sort('-createdAt');

      // no nearby booking history
      if (!nearbyBookings.length) {
        return res.status(200).json({
          message:
            'No parking history found near your current location.',

          recommendation: null,
        });
      }

      const {
        sortedRecommendations,
      } = await buildRecommendations(
        nearbyBookings
      );

      // top nearby recommendation
      const topRecommendation =
        sortedRecommendations[0];

      return res.status(200).json({
        message:
          'Nearby parking recommendation fetched successfully.',

        recommendation: topRecommendation,
      });
    }

    // =====================================================
    // GENERAL MOST RECENT / MOST USED
    // =====================================================

    const completedBookings =
      await Booking.find(bookingQuery)
.populate({
  path: 'parkingSpace',
  select:
    'title address city state zipCode status',
  match: {
    status: {
      $in: ['submitted', 'active'],
    },
  },
})
        .sort('-createdAt');

    // no booking history
    if (!completedBookings.length) {
      return res.status(200).json({
        message:
          'No completed bookings available for recommendations yet.',

        recommendation: null,
      });
    }

    const {
      sortedRecommendations,
    } = await buildRecommendations(
      completedBookings
    );

    // only TOP recommendation
    const topRecommendation =
      sortedRecommendations[0];

    return res.status(200).json({
      message:
        'Parking recommendation fetched successfully.',

      recommendation: topRecommendation,
    });
  } catch (error) {
    logger.error(
      'getUserRecommendations error',
      error
    );

    return res.status(500).json({
      message:
        'Failed to load recommendations',

      error: error.message,
    });
  }
};