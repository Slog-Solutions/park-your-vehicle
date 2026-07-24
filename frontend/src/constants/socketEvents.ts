// frontend/src/constants/socketEvents.ts
// Centralized Socket.IO Event Name Enums across all frontend modules

export const SOCKET_EVENTS = {
  // Support & Ticket Chat Events
  JOIN_TICKET: 'join_ticket',
  LEAVE_TICKET: 'leave_ticket',
  JOINED: 'joined',
  NEW_MESSAGE: 'new_message',
  TYPING: 'typing',
  TICKET_CLOSED: 'ticket_closed',
  TICKET_STATUS_CHANGE: 'ticket_status_change',
  NEW_USER_TICKET: 'new_user_ticket',
  NEW_BUYER_TICKET: 'new_buyer_ticket',
  AGENT_JOINED: 'agent_joined',

  // Personal Room Join Events
  JOIN_USER: 'join-user',
  JOIN_SELLER: 'join-seller',
  JOIN_CAPTAIN: 'join-captain',

  // Booking Direct Chat Events
  JOIN_BOOKING_CHAT: 'join_booking_chat',
  LEAVE_BOOKING_CHAT: 'leave_booking_chat',
  SEND_BOOKING_CHAT_MSG: 'send_booking_chat_message',
  BOOKING_CHAT_MSG: 'booking_chat_message',
  BOOKING_CHAT_UNREAD: 'booking_chat_unread_count',
  MARK_BOOKING_CHAT_READ: 'mark_booking_chat_read',
  BOOKING_CHAT_ERROR: 'booking_chat_error',
} as const;
