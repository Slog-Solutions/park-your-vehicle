# Backend Project Structure

> This document defines the standard architecture of this backend.
>
> Every module should follow the same structure.
> No developer should create new folders or files outside this architecture without a valid reason.

---

# High-Level Goals

The backend should be:

- Modular
- Easy to Debug
- Easy to Test
- Easy to Extend
- Easy to Maintain
- Consistent
- Scalable
- Production Ready

Business logic should have **one source of truth**.

No duplicate implementations.

---

# Project Structure

```
src/
│
├── app.js
├── server.js
│
├── config/
│   ├── database.js
│   ├── redis.js
│   ├── firebase.js
│   ├── cloudinary.js
│   ├── razorpay.js
│   ├── socket.js
│   └── env.js
│
├── routes/
│   ├── auth.routes.js
│   ├── booking.routes.js
│   ├── payment.routes.js
│   ├── refund.routes.js
│   ├── parking.routes.js
│   ├── owner.routes.js
│   ├── admin.routes.js
│   └── index.js
│
├── controllers/
│   ├── auth.controller.js
│   ├── booking.controller.js
│   ├── payment.controller.js
│   ├── refund.controller.js
│   ├── parking.controller.js
│   └── ...
│
├── services/
│   ├── auth.service.js
│   ├── booking.service.js
│   ├── payment.service.js
│   ├── refund.service.js
│   ├── parking.service.js
│   ├── invoice.service.js
│   ├── notification.service.js
│   ├── inventory.service.js
│   └── ...
│
├── repositories/
│   ├── booking.repository.js
│   ├── payment.repository.js
│   ├── refund.repository.js
│   ├── parking.repository.js
│   └── ...
│
├── models/
│   ├── User.js
│   ├── Booking.js
│   ├── Parking.js
│   ├── Payment.js
│   └── ...
│
├── middlewares/
│   ├── auth.middleware.js
│   ├── role.middleware.js
│   ├── validate.middleware.js
│   ├── error.middleware.js
│   ├── logger.middleware.js
│   └── rateLimiter.middleware.js
│
├── validators/
│   ├── auth.validator.js
│   ├── booking.validator.js
│   ├── payment.validator.js
│   └── ...
│
├── utils/
│   ├── logger.js
│   ├── apiResponse.js
│   ├── date.js
│   ├── currency.js
│   ├── pagination.js
│   ├── asyncHandler.js
│   └── constants.js
│
├── helpers/
│   ├── booking.helper.js
│   ├── payment.helper.js
│   ├── pricing.helper.js
│   └── ...
│
├── sockets/
│   ├── booking.socket.js
│   ├── parking.socket.js
│   └── index.js
│
├── workers/
│   ├── payment.worker.js
│   ├── refund.worker.js
│   ├── notification.worker.js
│   └── ...
│
├── jobs/
│   ├── cleanup.job.js
│   ├── bookingExpiry.job.js
│   ├── refundRetry.job.js
│   └── ...
│
├── events/
│   ├── booking.events.js
│   ├── payment.events.js
│   └── ...
│
├── constants/
│   ├── roles.js
│   ├── bookingStatus.js
│   ├── paymentStatus.js
│   ├── refundStatus.js
│   └── ...
│
├── docs/
│
├── tests/
│
└── scripts/

```

---

# Request Flow

```
Client

↓

Route

↓

Validation Middleware

↓

Authentication Middleware

↓

Controller

↓

Service

↓

Repository

↓

Database

↓

Service

↓

Controller

↓

API Response

```

Every request must follow this flow.

Controllers should never directly query the database.

---

# Responsibilities

## Routes

Only define endpoints.

Example

```
POST /booking/create
```

No business logic.

---

## Controllers

Controllers should only:

Receive Request

Call Service

Return Response

Example

```
BookingController

↓

bookingService.createBooking()

↓

return success response
```

Nothing else.

---

## Services

Services contain all business logic.

Example

```
Calculate Price

↓

Check Availability

↓

Reserve Slot

↓

Create Payment

↓

Create Booking

↓

Generate Invoice

↓

Notify User
```

Everything belongs here.

---

## Repository

Repositories communicate with MongoDB.

Example

```
BookingRepository

↓

Booking.find()

Booking.update()

Booking.create()

```

No business logic.

---

## Models

Only schema definitions.

Nothing else.

---

## Validators

Validate request body.

Nothing more.

---

## Middleware

Authentication

Authorization

Validation

Rate Limiting

Logging

Error Handling

No business logic.

---

## Helpers

Domain-specific reusable code.

Example

```
Calculate Refund

Generate Invoice Data

Booking Price Calculation

```

---

## Utils

Pure functions.

Example

```
formatCurrency()

formatDate()

pagination()

logger()

```

---

# Domain Ownership

Each business domain should have exactly one owner.

Example

Booking

```
booking.routes.js

↓

booking.controller.js

↓

booking.service.js

↓

booking.repository.js

```

Payment

```
payment.routes.js

↓

payment.controller.js

↓

payment.service.js

↓

payment.repository.js

```

Refund

```
refund.routes.js

↓

refund.controller.js

↓

refund.service.js

↓

refund.repository.js

```

No refund logic should live inside booking controller unless it simply calls RefundService.

---

# Dependency Rules

Allowed

```
Controller

↓

Service

↓

Repository

↓

Database
```

Allowed

```
Service

↓

Helper

↓

Utility
```

Not Allowed

```
Controller

↓

Database
```

Not Allowed

```
Route

↓

Database
```

Not Allowed

```
Middleware

↓

Business Logic
```

---

# Naming Convention

Use

```
booking.service.js

payment.service.js

refund.service.js

parking.service.js
```

Avoid

```
bookingNew.js

paymentFinal.js

payment2.js

bookingControllerLatest.js
```

---

# API Response Format

Success

```json
{
  "success": true,
  "message": "",
  "data": {}
}
```

Failure

```json
{
  "success": false,
  "message": "",
  "error": {}
}
```

---

# Error Handling

Use centralized error handler.

Never repeat

```
try {

}
catch {

}
```

in every controller.

---

# Logging

Use one logger.

Never use

```
console.log()
```

inside production code.

---

# Service Rules

A service should own exactly one business domain.

Example

BookingService

Responsible for:

- Create Booking

- Cancel Booking

- Extend Booking

- Booking Validation

Not Responsible for:

- Refund

- OTP

- Notification

Those belong to their own services.

---

# Code Quality Rules

Follow

- SOLID

- DRY

- KISS

- YAGNI

- Single Responsibility

- Consistent Naming

- One Source of Truth

---

# Refactoring Rules

When restructuring the project:

✔ Never change business logic.

✔ Never break APIs.

✔ Never duplicate logic.

✔ Merge duplicate implementations.

✔ Remove dead code.

✔ Remove commented code.

✔ Remove unused files.

✔ Standardize folder names.

✔ Move business logic into services.

✔ Keep controllers thin.

✔ Centralize error handling.

✔ Centralize logging.

✔ Preserve backward compatibility.

---

# Final Goal

The backend should feel like it was written by **one experienced engineering team**, not by multiple developers with different coding styles.

Every developer should immediately know:

- Where to find code.
- Where new code belongs.
- Which service owns which business logic.
- How a request flows through the system.
- How to debug any issue in minutes instead of hours.