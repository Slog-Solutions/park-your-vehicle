import api from "@/utils/api";
import type { BookingChatConversationResponse } from "@/features/booking-chat/types/types";

export const getBookingChatConversation = async (bookingId: string) => {
  const { data } = await api.get<BookingChatConversationResponse>(
    `/booking-chat/bookings/${bookingId}`
  );
  return data;
};

export const markBookingChatAsRead = async (bookingId: string) => {
  const { data } = await api.patch(`/booking-chat/bookings/${bookingId}/read`);
  return data;
};

export const postBookingChatMessage = async (bookingId: string, message: string) => {
  const { data } = await api.post(`/booking-chat/bookings/${bookingId}/messages`, {
    message,
  });
  return data;
};

export const fetchBookingChatUnreadSummary = async (bookingIds: string[]) => {
  if (!bookingIds.length) return {} as Record<string, number>;

  const { data } = await api.get("/booking-chat/unread-summary", {
    params: { bookingIds: bookingIds.join(",") },
  });

  return (data?.summary || {}) as Record<string, number>;
};

export const getMyBookingChats = async () => {
  const { data } = await api.get("/booking-chat/my-chats");
  return data;
};
