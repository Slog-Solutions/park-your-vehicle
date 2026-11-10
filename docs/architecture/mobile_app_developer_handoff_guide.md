# Mobile App Developer Handoff Guide: UPI VPA, Transaction IDs & Contact Numbers

This guide documents the API changes for **capturing contact numbers**, **Razorpay UPI VPA / Transaction IDs**, and **payment metadata** in the Slog Parking app.

---

## 1. Summary of Changes

1. **Mandatory Contact Number (`contactNumber`)**: All buyer bookings now require a contact number so that admin support and parking guards can reach the customer.
2. **Automated Razorpay Payment Metadata Capture**: When a payment completes via Razorpay (UPI, Cards, Netbanking, Wallets), the backend automatically extracts and stores:
   - **Razorpay Payment Method** (`upi`, `card`, `netbanking`, `wallet`, etc.)
   - **UPI VPA** (e.g. `customer@oksbi`, `user@paytm`)
   - **Bank Name** (e.g. `HDFC`, `SBI`, `ICICI`)
   - **Wallet Name** (e.g. `paytm`, `phonepe`)
   - **Transaction / RRN ID** (acquirer bank reference number)
3. **Enhanced Admin Search**: All of these fields (`contactNumber`, `razorpayUpiVpa`, `razorpayTransactionId`) are now indexed and searchable in the Super Admin Payment Operations console.

---

## 2. API Specifications & App Responsibilities

### A. Booking Creation Endpoints

#### 1. Buyer Pre-Booking: `POST /api/bookings`

- **Header Required**: `Authorization: Bearer <user_jwt_token>`
- **Request Body Change**:
  - The `contactNumber` field is now **mandatory** (string).
  - **Fallback behavior**: If the app omits `contactNumber`, the backend will fall back to `user.phone` from the user's profile. However, if the user account has no phone registered and `contactNumber` is omitted, the API will reject the request with `400 Bad Request`.

##### Example Request Body:
```json
{
  "parkingSpaceId": "64b1f2e8a1c9d4e5f0a2b3c4",
  "startTime": "2026-08-03T10:00:00.000Z",
  "endTime": "2026-08-03T12:00:00.000Z",
  "vehicleType": "car",
  "vehicleNumber": "DL01AB1234",
  "contactNumber": "+919876543210",
  "durationType": "hourly"
}
```

##### Error Response (When `contactNumber` and user profile phone are both missing):
```json
{
  "message": "contactNumber is required"
}
```

---

#### 2. Seller Walk-in QR / Cash Booking: `POST /api/bookings/walkin`

- **Header Required**: `Authorization: Bearer <seller_jwt_token>`
- **Request Body**:
  - `mobileNumber` is already **mandatory** for walk-in bookings and continues to be required.

##### Example Request Body:
```json
{
  "parkingSpaceId": "64b1f2e8a1c9d4e5f0a2b3c4",
  "vehicleType": "bike",
  "vehicleNumber": "UP16XY9999",
  "mobileNumber": "9876543210",
  "paymentMode": "pay_in",
  "paymentMethod": "cash"
}
```

---

### B. Payment Flow & Metadata Capture (No App Changes Needed!)

The mobile app **does not need to send UPI VPA or Transaction IDs manually**.
When the app opens the Razorpay SDK and the customer pays via UPI, Card, or Netbanking:
1. Razorpay generates the Payment ID (`pay_XXX`) and Order ID (`order_XXX`).
2. When the app calls `POST /api/payment/verify-payment` or when Razorpay fires the webhook (`payment.captured` / `order.paid`), the backend fetches the enriched metadata from Razorpay and saves it on the booking:

| Field on Booking | Type | Example | Description |
|:-----------------|:-----|:--------|:------------|
| `razorpayMethod` | `string` | `"upi"`, `"card"`, `"netbanking"`, `"wallet"` | Instrument used for payment |
| `razorpayUpiVpa` | `string` | `"customer@ybl"` | UPI Virtual Payment Address (VPA) |
| `razorpayBank` | `string` | `"HDFC"`, `"ICICI"` | Issuing Bank (for Cards / Netbanking) |
| `razorpayWallet` | `string` | `"paytm"` | Wallet provider name |
| `razorpayTransactionId` | `string` | `"321589012345"` | Bank RRN / Acquirer Reference Number |

---

## 3. Booking Response Object (Read-Only Fields)

When fetching booking details (`GET /api/bookings/:id` or `GET /api/bookings/my-bookings`), the returned JSON object now includes these payment metadata fields:

```json
{
  "_id": "66aedc1234567890abcdef12",
  "bookingType": "buyer",
  "paymentStatus": "paid",
  "paymentMethod": "razorpay",
  "totalPrice": 50,
  "contactNumber": "+919876543210",
  "razorpayMethod": "upi",
  "razorpayUpiVpa": "customer@ybl",
  "razorpayBank": null,
  "razorpayWallet": null,
  "razorpayTransactionId": "321589012345",
  "createdAt": "2026-08-03T10:00:00.000Z"
}
```

---

## 4. Checklist for App Team

- [ ] In **Buyer Checkout / Pre-Booking Screen**, ensure `contactNumber` is sent in `POST /api/bookings` payload.
- [ ] Auto-populate `contactNumber` input field from user profile if available, allowing the user to edit before confirming.
- [ ] Optionally display `razorpayUpiVpa` (e.g. `Paid via customer@ybl`) and `razorpayTransactionId` (e.g. `Ref: 321589012345`) on the **Booking Receipt / Order Summary screen** in the app after payment.
