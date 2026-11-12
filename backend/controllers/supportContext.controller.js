import { logger } from '../utils/logger.js';
import Booking from "../models/Booking.js";


export const getSupportContext = async (req, res) => {
  try {
    const userId = req.user._id;

    const [bookings, payments, activeParking] = await Promise.all([
      // Bookings
      Booking.find({ user: userId })
        .populate("parkingSpace", "title address photos")
        .sort({ createdAt: -1 })
        .limit(5)
        .lean(),

      // Payments
      Booking.find({ user: userId, paymentId: { $exists: true, $ne: null } })
        .populate("parkingSpace", "title")
        .sort({ updatedAt: -1 })
        .limit(5)
        .lean(),

      // Active parking
      Booking.find({
        user: userId,
        status: { $in: ["accepted", "active", "overdue"] },
      })
        .populate("parkingSpace", "title address")
        .sort({ createdAt: -1 })
        .limit(5)
        .lean(),
    ]);

    const [bookingTotal, paymentTotal, parkingTotal] = await Promise.all([
      Booking.countDocuments({ user: userId }),
      Booking.countDocuments({ user: userId, paymentId: { $exists: true, $ne: null } }),
      Booking.countDocuments({ user: userId, status: { $in: ["accepted", "active", "overdue"] } }),
    ]);

    return res.status(200).json({
      success: true,
      data: {
        booking: {
          type: "booking",
          total: bookingTotal,
          latest: bookings.map((b) => ({
            id: b._id,
            title: b.parkingSpace?.title || "Parking Booking",
            subtitle: `${b.vehicleNumber || ""} • ${b.status}`,
            amount: b.totalPrice,
            createdAt: b.createdAt,
            type: "booking",
            metadata: {
              bookingId: b._id,
              parkingSpaceId: b.parkingSpace?._id,
              parkingTitle: b.parkingSpace?.title,
              parkingAddress: b.parkingSpace?.address,
              paymentStatus: b.paymentStatus,
              paymentMethod: b.paymentMethod,
              bookingStatus: b.status,
              startTime: b.startTime,
              endTime: b.endTime,
              vehicleNumber: b.vehicleNumber,
              vehicleType: b.vehicleType,
              basePrice: b.basePrice,
              totalPrice: b.totalPrice,
              convenienceFee: b.convenienceFee,
              handlingFee: b.handlingFee,
              discountAmount: b.discountAmount,
              coupon: b.coupon?.code || null,
              invoiceUrl: b.invoiceUrl || null,
              isPass: b.isPass,
              passType: b.passType || null,
              refundStatus: b.refund?.status || null,
            },
          })),
        },

        payment: {
          type: "payment",
          total: paymentTotal,
          latest: payments.map((p) => ({
            id: p._id,
            title: p.parkingSpace?.title || "Parking Payment",
            subtitle: `${p.paymentMethod || "online"} • ${p.paymentStatus}`,
            amount: p.totalPrice,
            createdAt: p.updatedAt,
            type: "payment",
            metadata: {
              bookingId: p._id,
              paymentId: p.paymentId,
              orderId: p.orderId,
              paymentMethod: p.paymentMethod,
              paymentStatus: p.paymentStatus,
              refundStatus: p.refund?.status || null,
              refundAmount: p.refund?.amount || null,
              razorpayRefundId: p.refund?.razorpayRefundId || null,
              basePrice: p.basePrice,
              totalPrice: p.totalPrice,
              convenienceFee: p.convenienceFee,
              handlingFee: p.handlingFee,
              discountAmount: p.discountAmount,
              coupon: p.coupon?.code || null,
              invoiceUrl: p.invoiceUrl || null,
              vehicleNumber: p.vehicleNumber,
              parkingTitle: p.parkingSpace?.title,
            },
          })),
        },

        parking: {
          type: "parking",
          total: parkingTotal,
          latest: activeParking.map((p) => ({
            id: p._id,
            title: p.parkingSpace?.title || "Parking Session",
            subtitle: `${p.vehicleNumber} • ${p.status}`,
            amount: p.totalPrice,
            createdAt: p.createdAt,
            type: "parking",
            metadata: {
              bookingId: p._id,
              parkingSpaceId: p.parkingSpace?._id,
              parkingTitle: p.parkingSpace?.title,
              parkingAddress: p.parkingSpace?.address,
              startTime: p.startTime,
              endTime: p.endTime,
              startedAt: p.startedAt,
              sessionEndAt: p.sessionEndAt,
              status: p.status,
              vehicleNumber: p.vehicleNumber,
              vehicleType: p.vehicleType,
              isCurrentlyParked: p.isCurrentlyParked,
              overdueFinePaid: p.overdueFinePaid,
              paymentStatus: p.paymentStatus,
              totalPrice: p.totalPrice,
            },
          })),
        },
      },
    });
  } catch (error) {
    logger.error("support context error", error);
    return res.status(500).json({
      success: false,
      message: "Failed to fetch support context",
      error: error.message,
    });
  }
};