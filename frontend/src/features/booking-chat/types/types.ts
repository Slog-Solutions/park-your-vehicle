export type BookingChatRole = "buyer" | "seller";

export interface BookingChatUser {
  id: string;
  name?: string | null;
  role: BookingChatRole;
  token?: string | null;
}

export interface BookingChatMessage {
  _id: string;
  bookingChatId: string;
  senderId: string;
  senderRole: BookingChatRole;
  senderName: string;
  message: string;
  type: string;
  readBy: string[];
  createdAt: string;
  updatedAt?: string;
}

export interface BookingChatThread {
  _id: string;
  bookingId: string;
  buyerId: string;
  sellerId: string;
  parkingSpaceId?: string;
  lastMessage: string;
  lastMessageAt?: string | null;
  unreadCounts: {
    buyer: number;
    seller: number;
  };
  currentUserRole: BookingChatRole;
  currentUserUnreadCount: number;
}

export interface BookingChatConversationResponse {
  success: boolean;
  chat: BookingChatThread;
  booking: {
    bookingId: string;
    parkingSpaceTitle: string;
    buyer: { id: string; name: string };
    seller: { id: string; name: string };
  };
  messages: BookingChatMessage[];
  socket: {
    joinEvent: string;
    leaveEvent: string;
    sendEvent: string;
    messageEvent: string;
    unreadEvent: string;
    readEvent: string;
  };
}
