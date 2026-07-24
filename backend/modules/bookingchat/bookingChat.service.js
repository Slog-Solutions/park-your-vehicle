import mongoose from "mongoose";
import Booking from "../../models/Booking.js";
import BookingChat from "../../models/BookingChat.js";
import { Message } from "../../models/Message.js";
import ParkingSpace from "../../models/ParkingSpace.js";

const CHAT_SOCKET_EVENTS = {
  join: "join_booking_chat",
  leave: "leave_booking_chat",
  send: "send_booking_chat_message",
  message: "booking_chat_message",
  unread: "booking_chat_unread_count",
  read: "mark_booking_chat_read",
};

const toObjectId = (value) => {
  if (!value) return null;
  if (value instanceof mongoose.Types.ObjectId) return value;
  const str = typeof value === "object" ? String(value._id || value.id || "") : String(value);
  if (!mongoose.Types.ObjectId.isValid(str)) return null;
  return new mongoose.Types.ObjectId(str);
};

const getBookingWithParticipants = async (bookingId, userId) => {
  if (!mongoose.Types.ObjectId.isValid(bookingId)) return null;

  let booking = await Booking.findById(bookingId)
    .populate("user", "name email phone")
    .populate("providerId", "name email phone")
    .populate({
      path: "parkingSpace",
      select: "title owner",
      populate: { path: "owner", select: "name email phone" },
    });

  if (booking) return booking;

  // Fallback 1: Try finding a booking by parkingSpace ID for this user
  if (userId) {
    booking = await Booking.findOne({ parkingSpace: bookingId, user: userId })
      .sort({ createdAt: -1 })
      .populate("user", "name email phone")
      .populate("providerId", "name email phone")
      .populate({
        path: "parkingSpace",
        select: "title owner",
        populate: { path: "owner", select: "name email phone" },
      });

    if (booking) return booking;
  }

  // Fallback 2: Check if bookingId is actually a ParkingSpace ID, allow pre-booking chat
  const space = await ParkingSpace.findById(bookingId).populate("owner", "name email phone");
  if (space && space.owner) {
    return {
      _id: space._id,
      parkingSpace: space,
      user: { _id: userId, name: "Buyer" },
      providerId: space.owner,
      paymentStatus: "paid",
      status: "active",
      isSynthetic: true,
    };
  }

  return null;
};

export const buildBookingChatRoom = (bookingId) => `booking_chat_${bookingId}`;

export const emitBookingChatUnreadCounts = (io, chat) => {
  if (!io || !chat) return;

  const payloadForBuyer = {
    bookingId: chat.bookingId.toString(),
    unreadCount: Number(chat.unreadCounts?.buyer || 0),
    role: "buyer",
  };

  const payloadForSeller = {
    bookingId: chat.bookingId.toString(),
    unreadCount: Number(chat.unreadCounts?.seller || 0),
    role: "seller",
  };

  io.to(`user-${chat.buyerId}`).emit(CHAT_SOCKET_EVENTS.unread, payloadForBuyer);
  io.to(`provider-${chat.sellerId}`).emit(CHAT_SOCKET_EVENTS.unread, payloadForSeller);
  io.to(`seller-${chat.sellerId}`).emit(CHAT_SOCKET_EVENTS.unread, payloadForSeller);
};

export const serializeBookingChatMessage = (messageDoc) => ({
  _id: messageDoc._id?.toString?.() || String(messageDoc._id),
  bookingChatId:
    messageDoc.bookingChatId?.toString?.() || String(messageDoc.bookingChatId),
  senderId: messageDoc.senderId?.toString?.() || String(messageDoc.senderId),
  senderRole: messageDoc.senderRole,
  senderName: messageDoc.senderName,
  message: messageDoc.message,
  type: messageDoc.type,
  readBy: Array.isArray(messageDoc.readBy)
    ? messageDoc.readBy.map((id) => id?.toString?.() || String(id))
    : [],
  createdAt: messageDoc.createdAt,
  updatedAt: messageDoc.updatedAt,
});

export const serializeBookingChat = (chatDoc, access) => ({
  _id: chatDoc._id?.toString?.() || String(chatDoc._id),
  bookingId: chatDoc.bookingId?.toString?.() || String(chatDoc.bookingId),
  buyerId: chatDoc.buyerId?.toString?.() || String(chatDoc.buyerId),
  sellerId: chatDoc.sellerId?.toString?.() || String(chatDoc.sellerId),
  parkingSpaceId:
    chatDoc.parkingSpaceId?.toString?.() || String(chatDoc.parkingSpaceId || ""),
  lastMessage: chatDoc.lastMessage || "",
  lastMessageAt: chatDoc.lastMessageAt,
  unreadCounts: {
    buyer: Number(chatDoc.unreadCounts?.buyer || 0),
    seller: Number(chatDoc.unreadCounts?.seller || 0),
  },
  currentUserRole: access.role,
  currentUserUnreadCount: Number(chatDoc.unreadCounts?.[access.role] || 0),
});

export const resolveBookingChatAccess = async ({ bookingId, userId }) => {
  const booking = await getBookingWithParticipants(bookingId, userId);
  if (!booking) {
    return { ok: false, status: 404, message: "Booking not found" };
  }

  const extractId = (obj) => {
    if (!obj) return null;
    if (typeof obj === "string") return obj;
    if (obj._id) return String(obj._id);
    if (obj.id) return String(obj.id);
    return String(obj);
  };

  const buyerId = extractId(booking.user);
  const sellerId = extractId(booking.providerId) || extractId(booking.parkingSpace?.owner);

  if (!buyerId || !sellerId) {
    return {
      ok: false,
      status: 400,
      message: "Booking chat is unavailable because buyer or seller is missing",
    };
  }

  const currentUserId = String(userId);
  let role =
    currentUserId === buyerId ? "buyer" : currentUserId === sellerId ? "seller" : null;

  if (!role && booking.isSynthetic) {
    role = "buyer";
  }

  if (!role) {
    return { ok: false, status: 403, message: "Not authorized for this booking chat" };
  }

  if (!booking.isSynthetic && booking.paymentStatus !== "paid") {
    return {
      ok: false,
      status: 400,
      message: "Booking chat is available only after successful payment",
    };
  }

  if (["completed", "cancelled"].includes(String(booking.status || ""))) {
    return {
      ok: false,
      status: 400,
      message: "Booking chat is closed for completed or cancelled bookings",
    };
  }

  return {
    ok: true,
    booking,
    role,
    buyerId,
    sellerId,
    currentUserId,
  };
};

export const ensureBookingChat = async (access) => {
  const bookingId = access.booking._id;
  let chat = await BookingChat.findOne({ bookingId });

  if (!chat) {
    chat = await BookingChat.create({
      bookingId,
      buyerId: toObjectId(access.buyerId),
      sellerId: toObjectId(access.sellerId),
      parkingSpaceId: access.booking.parkingSpace?._id || access.booking.parkingSpace || null,
    });
  }

  return chat;
};

export const getBookingChatMessages = async (chatId) =>
  Message.find({ bookingChatId: chatId }).sort({ createdAt: 1 }).lean();

export const markBookingChatRead = async ({ chat, userId, role, io }) => {
  const currentUserId = toObjectId(userId);

  await Message.updateMany(
    {
      bookingChatId: chat._id,
      senderId: { $ne: currentUserId },
      readBy: { $ne: currentUserId },
    },
    { $addToSet: { readBy: currentUserId } }
  );

  chat.unreadCounts[role] = 0;
  await chat.save();
  emitBookingChatUnreadCounts(io, chat);

  return chat;
};

export const createBookingChatMessage = async ({
  bookingId,
  chat,
  senderId,
  senderRole,
  senderName,
  message,
  io,
}) => {
  const trimmedMessage = String(message || "").trim();
  if (!trimmedMessage) {
    return { ok: false, status: 400, message: "Message is required" };
  }

  const recipientRole = senderRole === "buyer" ? "seller" : "buyer";

  const createdMessage = await Message.create({
    bookingChatId: chat._id,
    senderId: toObjectId(senderId),
    senderRole,
    senderName: senderName || (senderRole === "buyer" ? "Buyer" : "Seller"),
    message: trimmedMessage,
    type: "text",
    readBy: [toObjectId(senderId)],
  });

  chat.lastMessage = trimmedMessage;
  chat.lastMessageAt = createdMessage.createdAt;
  chat.lastMessageSenderId = toObjectId(senderId);
  chat.unreadCounts[recipientRole] = Number(chat.unreadCounts?.[recipientRole] || 0) + 1;
  chat.unreadCounts[senderRole] = 0;
  await chat.save();

  const serializedMessage = serializeBookingChatMessage(createdMessage);

  if (io) {
    io.to(buildBookingChatRoom(bookingId)).emit(CHAT_SOCKET_EVENTS.message, {
      bookingId: String(bookingId),
      message: serializedMessage,
    });

    emitBookingChatUnreadCounts(io, chat);
  }

  return { ok: true, message: serializedMessage, chat };
};

export const getBookingChatUnreadSummary = async ({ bookingIds, userId }) => {
  const normalizedIds = bookingIds
    .map((id) => String(id || "").trim())
    .filter((id) => mongoose.Types.ObjectId.isValid(id));

  if (!normalizedIds.length) return {};

  const bookings = await Booking.find({
    _id: { $in: normalizedIds },
    paymentStatus: "paid",
    $or: [{ user: userId }, { providerId: userId }],
  })
    .select("_id user providerId parkingSpace")
    .populate({ path: "parkingSpace", select: "owner" })
    .lean();

  const roleByBookingId = new Map();
  bookings.forEach((booking) => {
    const bookingId = booking._id.toString();
    const buyerId = booking.user?.toString?.() || String(booking.user);
    const sellerId =
      booking.providerId?.toString?.() ||
      booking.parkingSpace?.owner?.toString?.() ||
      "";

    if (String(userId) === buyerId) roleByBookingId.set(bookingId, "buyer");
    if (String(userId) === sellerId) roleByBookingId.set(bookingId, "seller");
  });

  const chats = await BookingChat.find({
    bookingId: { $in: normalizedIds },
    $or: [{ buyerId: userId }, { sellerId: userId }],
  })
    .select("bookingId unreadCounts")
    .lean();

  const summary = {};
  normalizedIds.forEach((bookingId) => {
    summary[bookingId] = 0;
  });

  chats.forEach((chat) => {
    const bookingId = chat.bookingId.toString();
    const role = roleByBookingId.get(bookingId);
    if (!role) return;
    summary[bookingId] = Number(chat.unreadCounts?.[role] || 0);
  });

  return summary;
};

export const getBookingChatEventReference = () => ({
  joinEvent: CHAT_SOCKET_EVENTS.join,
  leaveEvent: CHAT_SOCKET_EVENTS.leave,
  sendEvent: CHAT_SOCKET_EVENTS.send,
  messageEvent: CHAT_SOCKET_EVENTS.message,
  unreadEvent: CHAT_SOCKET_EVENTS.unread,
  readEvent: CHAT_SOCKET_EVENTS.read,
});

// Booking chat is only valid while the booking is still actionable. Once a
// booking is completed/cancelled we remove the thread so web + Flutter stay in sync.
export const deleteBookingChatForBooking = async ({ bookingId, io } = {}) => {
  if (!bookingId || !mongoose.Types.ObjectId.isValid(String(bookingId))) return;

  const chat = await BookingChat.findOne({ bookingId });
  if (!chat) return;

  await Message.deleteMany({ bookingChatId: chat._id });
  await BookingChat.deleteOne({ _id: chat._id });

  if (io) {
    io.to(`user-${chat.buyerId}`).emit(CHAT_SOCKET_EVENTS.unread, {
      bookingId: String(bookingId),
      unreadCount: 0,
      role: "buyer",
    });

    io.to(`provider-${chat.sellerId}`).emit(CHAT_SOCKET_EVENTS.unread, {
      bookingId: String(bookingId),
      unreadCount: 0,
      role: "seller",
    });

    io.to(`seller-${chat.sellerId}`).emit(CHAT_SOCKET_EVENTS.unread, {
      bookingId: String(bookingId),
      unreadCount: 0,
      role: "seller",
    });
  }
};
