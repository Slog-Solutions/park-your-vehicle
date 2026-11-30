# Booking Domain Architecture (`BOOKING_ARCHITECTURE.md`)

This document describes the layered enterprise architecture, domain models, concurrency controls, pricing engine, and event flows for the **Booking Domain** in `ParkYourVehicle`.

---

## 1. Layered Domain Breakdown

```
+-------------------------------------------------------------------------------+
|                            HTTP CLIENTS & SOCKETS                             |
+-------------------------------------------------------------------------------+
                                       |
                                       v  (Express Router)
+-------------------------------------------------------------------------------+
|                           routes/booking.js (317 lines)                       |
|   • Declarative endpoint mapping & authentication middleware ('protect')      |
+-------------------------------------------------------------------------------+
                                       |
                                       v  (Controller Delegation)
+-------------------------------------------------------------------------------+
|                      controllers/booking.js (382 lines)                       |
|   • HTTP Request Parsing (req.body, req.params, req.query, req.user)          |
|   • Calls BookingService & returns standardized HTTP responses                |
+-------------------------------------------------------------------------------+
                                       |
                                       v  (Service Invocation)
+-------------------------------------------------------------------------------+
|                   services/booking.service.js (2,509 lines)                   |
|   • Single Source of Truth for Booking Lifecycle & Business Logic             |
|   • Concurrency Locking, OTP Verification, Timer Scheduling, Socket Emits     |
+-------------------------------------------------------------------------------+
         |                    |                   |                  |
         v                    v                   v                  v
+------------------+ +-----------------+ +----------------+ +------------------+
| Pricing Engine   | | Availability    | | Concurrency    | | Payment & Refund |
| pricing.helper.js| | availabilitySvc | | lockService.js | | payment/refund   |
+------------------+ +-----------------+ +----------------+ +------------------+
```

---

## 2. Domain Models & Schemas

1. **`Booking` (`models/Booking.js`):**
   - Core reservation entity tracking customer, parking space, vehicle type, duration (`hourly`, `day`, `pass`), start/end timestamps, financial breakdown (`totalAmount`, `discountAmount`), status (`pending`, `confirmed`, `active`, `completed`, `cancelled`), and `paymentStatus` (`pending`, `paid`, `refunded`).
2. **`BookedSlot` (`models/BookedSlot.js`):**
   - Granular time-interval reservation record used for fast interval queries and audit checks.
3. **`Reservation` (`models/Reservation.js`):**
   - Temporary hold-window lock record created during slot hold/checkout initialization.

---

## 3. Concurrency & Race Condition Protection

Parking reservations are vulnerable to double-booking when multiple users attempt to reserve the final spot simultaneously.
- **Mutex Locking (`lockService.withLock`):** Every booking creation, slot hold, walk-in creation, and check-in/check-out operation is wrapped in a distributed lock keyed by `lockKey = "booking_space_" + parkingSpaceId`.
- **Atomic Availability Verification (`availabilityService.getAvailability`):** Inside the lock, active slots are calculated dynamically against physical capacity (`inventoryService.getCapacity`). If `availableSpots <= 0`, the transaction aborts with HTTP `400` / `409` before creating any database record.

---

## 4. Authoritative Pricing Engine (`helpers/pricing.helper.js`)

All pricing calculations are centralized in `calculatePrice`:
1. **Dynamic Overrides Resolution:** Scans `parking.pricingOverrides` for active date-range or day-of-week (`daysOfWeek`) pricing rules.
2. **Hourly Slab Pricing:** Evaluates progressive tiered slabs (`fixed` flat fees or `increment` per-hour rates within hour bands).
3. **Daily & Pass Rates:** Evaluates full-day rates (`days = Math.ceil(hours / 24)`) and subscription pass tiers.

---

## 5. Lifecycle Timers & Expiration Handlers

The Booking Service manages time-critical reservation timers via `config/timings.js`:
- **`HOLD_WINDOW_MS` (Hold Window):** When a user calls `/hold-slot`, the slot is locked for `HOLD_WINDOW_MS`. If unconfirmed, the hold auto-expires.
- **`PAYMENT_WINDOW_MS` (Payment Window):** When `/` (`createBooking`) is called, an unpaid booking is allowed `PAYMENT_WINDOW_MS` to complete payment.
- **In-Memory Timer Registry (`bookingTimers` Map):** Tracks active timeouts (`bookingTimers.set(bookingId, timeout)`) so that early check-in or checkout immediately cancels pending expiration timers (`clearTimeout(bookingTimers.get(id))`).

---

## 6. Real-Time Socket.io & Notification Flows

When booking state transitions occur, `booking.service.js` dispatches events to sync clients and providers:
- **`booking-updated` Event:** Emitted to `global.io` and specific user rooms (`user-${uid}`) when a booking is created, paid, confirmed, cancelled, or refunded.
- **`pass-update` Event:** Emitted to customer and provider rooms when a pass check-in/check-out scan occurs.
- **`provider-booking-received` Event:** Emitted to provider rooms when a new reservation is created for their parking space.
- **SMS & Email Alerts:** Uses `sendBulkSms` and `sendNotificationToUser` to dispatch OTP codes and PDF invoices.
