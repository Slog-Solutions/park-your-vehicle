import express from "express";
import { protect } from "../middlewares/auth.js";
import {
  createBookingChatMessage,
  ensureBookingChat,
  getBookingChatEventReference,
  getBookingChatMessages,
  getBookingChatUnreadSummary,
  markBookingChatRead,
  resolveBookingChatAccess,
  serializeBookingChat,
  serializeBookingChatMessage,
} from "../services/bookingChat.service.js";

import Booking from "../models/Booking.js";
import BookingChat from "../models/BookingChat.js";
import ParkingSpace from "../models/ParkingSpace.js";
import { logger } from '../utils/logger.js';

const router = express.Router();

// Get all active booking chats for current user (seller or buyer)
router.get("/my-chats", protect, async (req, res) => {
  try {
    const userId = req.user._id;

    // Find all parking spaces owned by this user
    const mySpaces = await ParkingSpace.find({ owner: userId }).select("_id").lean();
    const spaceIds = mySpaces.map((s) => s._id);

    // Find all bookings for this user's spaces or where providerId = userId
    const myBookings = await Booking.find({
      $or: [{ providerId: userId }, { user: userId }, { parkingSpace: { $in: spaceIds } }],
    }).select("_id").lean();
    const bookingIds = myBookings.map((b) => b._id);

    // Query BookingChat by buyerId, sellerId, parkingSpaceId, or bookingId
    const chats = await BookingChat.find({
      $or: [
        { buyerId: userId },
        { sellerId: userId },
        { bookingId: { $in: bookingIds } },
        { parkingSpaceId: { $in: spaceIds } },
      ],
    })
      .sort({ updatedAt: -1 })
      .populate("buyerId", "name email phone")
      .populate("sellerId", "name email phone")
      .populate("parkingSpaceId", "title address")
      .populate("bookingId", "bookingId vehicleNumber status")
      .lean();

    return res.status(200).json({ success: true, chats });
  } catch (error) {
    logger.error("[booking-chat] my-chats error", error);
    return res.status(500).json({ success: false, message: "Failed to load chats" });
  }
});

// Booking chat endpoints are intentionally small and isolated so Flutter can
// reuse them without depending on the support-ticket module.
router.get("/unread-summary", protect, async (req, res) => {
  try {
    const rawIds = String(req.query.bookingIds || "");
    const bookingIds = rawIds.split(",").map((id) => id.trim()).filter(Boolean);

    // Hardening: cap the number of bookingIds to prevent unbounded queries
    if (bookingIds.length > 100) {
      return res.status(400).json({ success: false, message: 'Too many bookingIds (max 100)' });
    }

    const summary = await getBookingChatUnreadSummary({
      bookingIds,
      userId: req.user._id,
    });

    return res.status(200).json({ success: true, summary });
  } catch (error) {
    logger.error("[booking-chat] unread-summary error", error);
    return res.status(500).json({ success: false, message: "Failed to load unread summary" });
  }
});

router.get("/bookings/:bookingId", protect, async (req, res) => {
  try {
    const access = await resolveBookingChatAccess({
      bookingId: req.params.bookingId,
      userId: req.user._id,
    });

    if (!access.ok) {
      return res.status(access.status).json({ success: false, message: access.message });
    }

    const chat = await ensureBookingChat(access);
    const messages = await getBookingChatMessages(chat._id);

    return res.status(200).json({
      success: true,
      chat: serializeBookingChat(chat, access),
      booking: {
        bookingId: access.booking._id,
        parkingSpaceTitle: access.booking.parkingSpace?.title || "Parking Booking",
        buyer: {
          id: access.buyerId,
          name: access.booking.user?.name || "Buyer",
        },
        seller: {
          id: access.sellerId,
          name:
            access.booking.providerId?.name ||
            access.booking.parkingSpace?.owner?.name ||
            "Seller",
        },
      },
      messages: messages.map(serializeBookingChatMessage),
      socket: getBookingChatEventReference(),
    });
  } catch (error) {
    logger.error("[booking-chat] get conversation error", error);
    return res.status(500).json({ success: false, message: "Failed to load booking chat" });
  }
});

router.patch("/bookings/:bookingId/read", protect, async (req, res) => {
  try {
    const access = await resolveBookingChatAccess({
      bookingId: req.params.bookingId,
      userId: req.user._id,
    });

    if (!access.ok) {
      return res.status(access.status).json({ success: false, message: access.message });
    }

    const chat = await ensureBookingChat(access);
    await markBookingChatRead({
      chat,
      userId: req.user._id,
      role: access.role,
      io: req.app.get("io"),
    });

    return res.status(200).json({ success: true, unreadCount: 0 });
  } catch (error) {
    logger.error("[booking-chat] mark read error", error);
    return res.status(500).json({ success: false, message: "Failed to mark chat as read" });
  }
});

router.post("/bookings/:bookingId/messages", protect, async (req, res) => {
  try {
    const access = await resolveBookingChatAccess({
      bookingId: req.params.bookingId,
      userId: req.user._id,
    });

    if (!access.ok) {
      return res.status(access.status).json({ success: false, message: access.message });
    }

    const chat = await ensureBookingChat(access);
    const result = await createBookingChatMessage({
      bookingId: req.params.bookingId,
      chat,
      senderId: req.user._id,
      senderRole: access.role,
      senderName: req.user.name,
      message: req.body.message,
      io: req.app.get("io"),
    });

    if (!result.ok) {
      return res.status(result.status).json({ success: false, message: result.message });
    }

    return res.status(201).json({
      success: true,
      message: result.message,
      unreadCounts: result.chat.unreadCounts,
    });
  } catch (error) {
    logger.error("[booking-chat] send message error", error);
    return res.status(500).json({ success: false, message: "Failed to send message" });
  }
});

export default router;
