import { io, Socket } from "socket.io-client";
import type { BookingChatMessage, BookingChatUser } from "@/features/booking-chat/types/types";

let socket: Socket | null = null;
let activeUserId: string | null = null;

const SOCKET_URL = (() => {
  const raw = import.meta.env.VITE_SOCKET_URL || import.meta.env.VITE_BASE_URL;
  if (raw) return raw;
  // Same-origin fallback (works behind Nginx/ALB on any port) — matches the
  // pattern used everywhere else in the app (features/support-chat/services/supportChatSocket.ts,
  // SocketContext.tsx, Dash.tsx). A hardcoded :5000 here would bypass nginx's
  // /socket.io/ proxy entirely and fail on any deployment that doesn't expose
  // the backend container's port directly to the host.
  if (typeof window !== "undefined") {
    return window.location.origin;
  }
  return "";
})();

export const getBookingChatSocket = (user: BookingChatUser): Socket => {
  if (socket && activeUserId === user.id) return socket;

  if (socket) {
    socket.disconnect();
    socket = null;
  }

  activeUserId = user.id;

  socket = io(SOCKET_URL, {
    transports: ["websocket", "polling"],
    withCredentials: true,
    auth: {
      userId: user.id,
      role: user.role,
      name: user.name || "User",
      token: user.token || localStorage.getItem("token") || "",
    },
  });

  socket.on("connect", () => {
    // Personal rooms keep unread counters in sync even while the modal is closed.
    socket?.emit("join-user", user.id);
    socket?.emit("join-seller", user.id);
    socket?.emit("join-provider-bookings", user.id);
  });

  return socket;
};

export const joinBookingChatRoom = (bookingId: string) => {
  socket?.emit("join_booking_chat", { bookingId });
};

export const leaveBookingChatRoom = (bookingId: string) => {
  socket?.emit("leave_booking_chat", { bookingId });
};

export const sendBookingChatMessage = (bookingId: string, message: string) => {
  socket?.emit("send_booking_chat_message", { bookingId, message });
};

export const markBookingChatReadViaSocket = (bookingId: string) => {
  socket?.emit("mark_booking_chat_read", { bookingId });
};

export const onBookingChatMessage = (
  handler: (payload: { bookingId: string; message: BookingChatMessage }) => void
) => {
  socket?.on("booking_chat_message", handler);
  return () => socket?.off("booking_chat_message", handler);
};

export const onBookingChatUnread = (
  handler: (payload: { bookingId: string; unreadCount: number; role: string }) => void
) => {
  socket?.on("booking_chat_unread_count", handler);
  return () => socket?.off("booking_chat_unread_count", handler);
};

export const onBookingChatError = (
  handler: (payload: { bookingId?: string; message?: string }) => void
) => {
  socket?.on("booking_chat_error", handler);
  return () => socket?.off("booking_chat_error", handler);
};
