# Booking Chat Integration Notes

This module is the direct buyer/seller chat for a paid booking.

## REST

- `GET /api/booking-chat/bookings/:bookingId`
  - Loads or creates the booking chat thread.
  - Returns `chat`, `booking`, `messages`, and `socket` event names.
- `PATCH /api/booking-chat/bookings/:bookingId/read`
  - Marks all incoming messages as read for the current user.
- `POST /api/booking-chat/bookings/:bookingId/messages`
  - Sends a message with body `{ "message": "hello" }`.
- `GET /api/booking-chat/unread-summary?bookingIds=id1,id2`
  - Returns unread count per booking for badge counters.

## Socket Events

- Client emit `join_booking_chat`
  - Payload: `{ bookingId }`
- Client emit `leave_booking_chat`
  - Payload: `{ bookingId }`
- Client emit `send_booking_chat_message`
  - Payload: `{ bookingId, message }`
- Client emit `mark_booking_chat_read`
  - Payload: `{ bookingId }`
- Server emit `booking_chat_message`
  - Payload:
    - `bookingId: string`
    - `message: { _id, bookingChatId, senderId, senderRole, senderName, message, type, readBy, createdAt }`
- Server emit `booking_chat_unread_count`
  - Payload:
    - `bookingId: string`
    - `unreadCount: number`
    - `role: "buyer" | "seller"`
- Server emit `booking_chat_error`
  - Payload: `{ bookingId?, message? }`

## Access Rules

- Chat is allowed only when `booking.paymentStatus === "paid"`.
- Only the booking buyer and booking seller/provider can join.

## Personal Rooms Used By Backend

- Buyer notifications: `user-${buyerId}`
- Seller notifications: `provider-${sellerId}` and `seller-${sellerId}`
