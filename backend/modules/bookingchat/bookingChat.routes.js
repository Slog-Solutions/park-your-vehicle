import express from "express";
import { protect } from "../../middleware/auth.js";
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
} from "./bookingChat.service.js";

const router = express.Router();

// Booking chat endpoints are intentionally small and isolated so Flutter can
// reuse them without depending on the support-ticket module.
router.get("/unread-summary", protect, async (req, res) => {
  try {
    const rawIds = String(req.query.bookingIds || "");
    const bookingIds = rawIds.split(",").map((id) => id.trim()).filter(Boolean);
    const summary = await getBookingChatUnreadSummary({
      bookingIds,
      userId: req.user._id,
    });

    return res.status(200).json({ success: true, summary });
  } catch (error) {
    console.error("[booking-chat] unread-summary error", error);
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
    console.error("[booking-chat] get conversation error", error);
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
    console.error("[booking-chat] mark read error", error);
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
    console.error("[booking-chat] send message error", error);
    return res.status(500).json({ success: false, message: "Failed to send message" });
  }
});

export default router;
