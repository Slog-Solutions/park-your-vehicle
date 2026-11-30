import mongoose from 'mongoose';

const refundSchema = new mongoose.Schema({
  percent: { type: Number, default: 0 }, // percent refunded
  amount: { type: Number, default: 0 }, // absolute amount refunded
    razorpayRefundId: {
    type: String,
    default: null,
  },
  status: {
    type: String,
    enum: ['pending', 'processed', 'failed', 'not_applicable'],
    default: null,
  },
  refundRequestedAt: {
  type: Date,
  default: Date.now,
},
  processedAt: { type: Date, default: null }, // when refund was recorded / processed
  refundedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'ParkFinderSecondUser', default: null }, // optional actor who processed refund
  reason: { type: String, default: null },   // internal reason code (e.g. slot_expired_before_payment, user_cancellation)
  message: { type: String, default: null },  // customer-facing explanation shown in the app
  gatewayError: { type: String, default: null }, // actual gateway error message/code if failed
}, { _id: false });

const financialBreakdownSchema = new mongoose.Schema({
  // === 1. Base Parking Pricing ===
  baseRate: { type: Number, default: 0 },
  discountAmount: { type: Number, default: 0 },
  couponDiscount: { type: Number, default: 0 },
  couponSponsoredBy: { type: String, enum: ['platform', 'seller', 'none'], default: 'none' },
  parkingRevenue: { type: Number, default: 0 },

  // === 2. Platform Customer Fees (100% Platform Revenue) ===
  convenienceFee: { type: Number, default: 0 },
  handlingFee: { type: Number, default: 0 },
  bookingFee: { type: Number, default: 0 },
  lateFee: { type: Number, default: 0 },

  // === 3. Gateway & Partner Costs ===
  gatewayFee: { type: Number, default: 0 },
  referralCost: { type: Number, default: 0 },

  // === 4. Taxes (GST) ===
  gstOnPlatformFees: { type: Number, default: 0 },
  gstOnParkingRevenue: { type: Number, default: 0 },
  gstOnCommission: { type: Number, default: 0 },

  // === 5. Totals (Customer vs. Seller vs. Platform) ===
  customerPaid: { type: Number, default: 0 },
  platformCommission: { type: Number, default: 0 },
  vendorNetEarning: { type: Number, default: 0 },
  platformGrossRevenue: { type: Number, default: 0 },
  platformNetProfit: { type: Number, default: 0 },

  // === 6. Refund Snapshot ===
  refundAmount: { type: Number, default: 0 },
  refundPercent: { type: Number, default: 0 },
  cancellationFeeRetained: { type: Number, default: 0 },
  refundReason: { type: String, default: null },
}, { _id: false });

const bookingSchema = new mongoose.Schema({
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'ParkFinderSecondUser',
    required: true,
  },
  parkingSpace: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'ParkfindersecondParkingSpace',
    required: true,
  },
  providerId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'ParkFinderSecondUser',
    default: null,
  },
  // Assigned physical slot (only when the space has a published layout).
  slot: {
    slotId: { type: mongoose.Schema.Types.ObjectId, ref: 'LayoutSlot', default: null },
    code: { type: String, default: null },   // e.g. "L1-A-01"
    label: { type: String, default: null },  // e.g. "A-01"
    levelName: { type: String, default: null },
  },

  // handle pass
  isPass: {
  type: Boolean,
  default: false
},

passType: {
  type: String,
  enum: ["weekly", "monthly"],
  default: null
},

passCode: {
  type: String,
  default: null
},

passStart: Date,
passEnd: Date,

passUsage: [
  {
    checkInTime: Date,
    checkOutTime: Date
  }
],

isCurrentlyParked: {
  type: Boolean,
  default: false
},

  pricePerHour: {
    type: Number,
    // required: true,
  },

  convenienceFee: { type: Number, default: 0 },
handlingFee: { type: Number, default: 0 },
lateFee: { type: Number, default: 0 },
  startTime: {
    type: Date,
    required: true,
  },
  endTime: {
    type: Date,
    default: null,
  },
  basePrice: {
  type: Number,
  required: true,
  default: 0
},
  totalPrice: {
    type: Number,
    required: true,
    default: 0,
  },
  discountPercent: { type: Number, default: 0 },
discountAmount: { type: Number, default: 0 },
priceAfterDiscount: { type: Number, default: 0 },

chargesApplied: { type: Boolean, default: false },
  sellerRatedBuyer: { type: Boolean, default: false },

  vehicleNumber: String,
  customerName: String,
  vehicleType: String,
  vehicleModel: String,
  contactNumber: String,
  chassisNumber: String,
  drivingLicenseUrl: String,
  status: {
    type: String,
    enum: ['pending', 'accepted', 'rejected', 'confirmed', 'active', 'overdue', 'completed', 'cancelled'],
    default: 'pending',
  },
  paymentStatus: {
    type: String,
    enum: ['pending', 'paid', 'refunded', 'failed', 'unpaid'],
    default: 'pending',
  },
  paymentMode: {
    type: String,
    enum: ['pay_in', 'pay_out'],
    default: 'pay_in',
  },
  durationType: {
    type: String,
    enum: ['hourly', 'day', 'pass'],
    default: 'hourly',
  },
  paymentMethod:{
    type:String,
    // 'fastag' added because existing documents already carry it (from
    // before this enum existed / a since-removed code path) — any .save()
    // on those bookings was failing Mongoose validation, e.g. invoice
    // regeneration at routes/payment.js's invoice endpoint.
    enum:['razorpay','cashfree','cash','fastag'],
    default:null
  },
  bookingType:{
    type:String,
    enum:["buyer","walkin","fastag"],
    default:"buyer"
  },
  cashCollectedBy: {
  type: mongoose.Schema.Types.ObjectId,
  ref: "ParkFinderSecondUser",
  default: null
},
  paymentId:{
    type:String,
    default:null
  },
  orderId:{
    type:String,
    default:null
  },
  razorpayMethod: {
    type: String, // e.g. 'upi', 'card', 'netbanking', 'wallet', 'emi', 'cod'
    default: null,
  },
  razorpayUpiVpa: {
    type: String, // e.g. 'user@ybl', 'user@paytm'
    default: null,
    index: true,
  },
  razorpayBank: {
    type: String, // e.g. 'HDFC', 'SBI', 'ICICI'
    default: null,
  },
  razorpayWallet: {
    type: String, // e.g. 'paytm', 'phonepe'
    default: null,
  },
  razorpayTransactionId: {
    type: String, // Razorpay acquirer_data.rrn or acquirer_data.transaction_id
    default: null,
    index: true,
  },
  cashfreeOrderId: {
    type: String,
    default: null,
    index: true,
  },
  cashfreePaymentId: {
    type: String,
    default: null,
    index: true,
  },
  qrCodeId: {
    type: String,
    default: null,
    index: true,
  },
  fineQrId: {
    type: String,
    default: null,
    index: true,
  },
  coupon: {
  code: String,
  discountAmount: Number,
  couponId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Coupon",
  },
vehicleNumber:String
},
  // OTPs
  otp: {
    type: String,
    default: null,
  },
  otpProvider: {
    type: String,
    enum: ['local', 'twilio_verify'],
    default: 'local',
  },
  otpPhone: {
    type: String,
    default: null,
  },
  otpExpires: {
    type: Date,
    default: null,
  },
  otpVerified: {
    type: Boolean,
    default: false,
  },

  // session timing
  startedAt: {
    type: Date,
    default: null,
  },
  sessionEndAt: {
    type: Date,
    default: null,
  },
  completedAt: {
    type: Date,
    default: null,
  },

  // notification flags
checkinReminderSent: {
  type: Boolean,
  default: false,
},
checkoutReminderSent: {
  type: Boolean,
  default: false,
},

  // second / checkout OTP
  secondOtp: {
    type: String,
    default: null,
  },
  secondOtpProvider: {
    type: String,
    enum: ['local', 'twilio_verify'],
    default: 'local',
  },
  secondOtpPhone: {
    type: String,
    default: null,
  },
  secondOtpExpires: {
    type: Date,
    default: null,
  },
  overdueFinePaid: {
    type: Boolean,
    default: true,
  },
  // Security: Attempt counters and lockouts to prevent brute-force attacks (H3)
  otpAttempts: {
    type: Number,
    default: 0,
  },
  secondOtpAttempts: {
    type: Number,
    default: 0,
  },
  otpLocked: {
    type: Boolean,
    default: false,
  },
  secondOtpLocked: {
    type: Boolean,
    default: false,
  },

  // cancellation/refund metadata
  cancelledAt: {
    type: Date,
    default: null,
  },
  cancelledBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'ParkFinderSecondUser',
    default: null,
  },
  cancelReason: {
    type: String,
    enum: [
      'user_cancellation',
      'seller_cancellation',
      'admin_cancellation',
      'admin_refund',
      'no_show',
      'no_checkout',
      'payment_expired',
      'slot_expired_before_payment',
      'system',
      null
    ],
    default: null,
  },
  cancellationNote: {
    type: String,
    default: null,
  },
  completionReason: {
    type: String,
    enum: ['normal_checkout', 'force_checkout', 'auto_complete_overdue', 'pass_expired', null],
    default: null,
  },
  refund: {
    type: refundSchema,
    default: () => ({}),
  },
  financialBreakdown: {
    type: financialBreakdownSchema,
    default: null,
  },
  // Per-booking payout settlement tracking (Payout Settlement system).
  // Booking-level, not period-level like the older PayoutSettlement
  // periodStart/periodEnd model — a backdated booking landing inside an
  // already-settled window is either missed or double-counted under a
  // pure period match; per-booking status has no such gap. 'processing'
  // exists so a settlement batch can be claimed atomically (see
  // payoutSettlement.service.js) before its total is summed, so two
  // admins triggering a payout for the same vendor at once can never both
  // pay out the same booking — the second claim matches zero rows.
  settlement: {
    status: {
      type: String,
      enum: ['unsettled', 'processing', 'settled'],
      default: 'unsettled',
      index: true,
    },
    settlementId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'PayoutSettlement',
      default: null,
      // Indexed via the explicit bookingSchema.index({'settlement.settlementId':1})
      // call below, not here — declaring it both ways ("index: true" +
      // schema.index()) is what triggers Mongoose's "Duplicate schema
      // index" warning at boot.
    },
    claimedAt: { type: Date, default: null },
    settledAt: { type: Date, default: null },
    // vendorNetEarning frozen at the moment this booking was claimed —
    // survives even if a later config change would recompute it
    // differently, and is what the settlement's total is actually built
    // from (never re-derived from a live percentage at payout time).
    settledAmount: { type: Number, default: null },
  },
  partner: {
    partnerClient: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'PartnerClient',
      default: null,
    },
    partnerCode: {
      type: String,
      default: null,
    },
    vendorBookingRef: {
      type: String,
      default: null,
    },
    idempotencyKey: {
      type: String,
      default: null,
    },
  },
    buyerRatedSeller: {
    type: Boolean,
    default: false,
  },
  sellerRatedBuyer: {
    type: Boolean,
    default: false,
  },
graceNotified: {
  type: Boolean,
  default: false
},
invoiceNumber:String,
invoiceUrl:String,
invoiceGenerated:{
 type:Boolean,
 default:false
},

  createdAt: {
    type: Date,
    default: Date.now,
  },
}, {
  // Mongoose's default .save() re-validates EVERY path on the document, not
  // just the ones this call actually changed. There are legacy documents in
  // this collection with stale/invalid values in bookingType/paymentMethod
  // (e.g. "fastag" — never a valid value for either enum, predating a schema
  // tightening or written by a since-removed path). Loading one of those and
  // calling .save() to update something unrelated (invoice fields, status,
  // OTPs, ...) throws a ValidationError for a field nobody touched.
  // That isn't just the /invoice endpoint's problem: verify-payment also
  // calls booking.save() after confirming a captured Razorpay payment — if
  // that booking happens to carry legacy bad data, the payment would be
  // captured by Razorpay and the confirmation save would still throw,
  // returning "Payment verification failed" to a customer who was actually
  // charged. validateModifiedOnly makes every .save() across the codebase
  // validate only the paths it actually modified, closing that off, with
  // no change to any business logic.
  validateModifiedOnly: true,
});

/**
 * Backward-compatible read helper:
 * Returns the immutable financialBreakdown if present; otherwise generates a fallback
 * breakdown from legacy totalPrice / priceAfterDiscount / convenienceFee / handlingFee / lateFee.
 */
bookingSchema.methods.getFinancialBreakdown = function() {
  if (this.financialBreakdown && this.financialBreakdown.vendorNetEarning !== undefined) {
    return this.financialBreakdown;
  }
  const gross = Number(this.totalPrice || 0);
  const comm = this.paymentMethod === 'cash' ? 0 : Number((gross * 0.10).toFixed(2));
  return {
    baseRate: Number(this.basePrice || gross),
    discountAmount: Number(this.discountAmount || 0),
    couponDiscount: 0,
    couponSponsoredBy: 'none',
    parkingRevenue: gross,
    convenienceFee: Number(this.convenienceFee || 0),
    handlingFee: Number(this.handlingFee || 0),
    bookingFee: 0,
    lateFee: Number(this.lateFee || 0),
    gatewayFee: 0,
    referralCost: 0,
    gstOnPlatformFees: 0,
    gstOnParkingRevenue: 0,
    gstOnCommission: 0,
    customerPaid: gross,
    platformCommission: comm,
    vendorNetEarning: Number((gross - comm).toFixed(2)),
    platformGrossRevenue: comm + Number(this.convenienceFee || 0) + Number(this.handlingFee || 0) + Number(this.lateFee || 0),
    platformNetProfit: comm + Number(this.convenienceFee || 0) + Number(this.handlingFee || 0) + Number(this.lateFee || 0),
    refundAmount: Number(this.refund?.amount || 0),
    refundPercent: Number(this.refund?.percent || 0),
    cancellationFeeRetained: 0,
    refundReason: this.refund?.reason || null,
  };
};

bookingSchema.index({
  user: 1,
  parkingSpace: 1,
  paymentStatus: 1,
});

bookingSchema.index({
  user: 1,
  parkingSpace: 1,
  paymentStatus: 1,
  createdAt: -1,
});

bookingSchema.index({
  user: 1,
  createdAt: -1,
});

bookingSchema.index({
  user: 1,
  status: 1,
  createdAt: -1,
});

bookingSchema.index({
  parkingSpace: 1,
  startTime: -1,
});

bookingSchema.index({
  parkingSpace: 1,
  bookingType: 1,
  startTime: -1,
});

bookingSchema.index({
  createdAt: -1,
});

// Serves the superadmin payment ledger's stats/analytics/revenue-graph
// aggregations (getAdminPayments, controllers/payment.controller.js) —
// each matches on `paymentStatus` alone (no user/parkingSpace prefix, so
// the other paymentStatus-containing compound indexes above can't be used)
// then groups by createdAt date parts. Without this, those 3-4 parallel
// aggregations were full collection scans on every page load, worsening
// as the booking collection grows — the reported slowness on
// /api/payment/admin/payments.
bookingSchema.index({
  paymentStatus: 1,
  createdAt: -1,
});

bookingSchema.index({
  providerId: 1,
});

bookingSchema.index({
  status: 1,
  startTime: 1,
  endTime: 1,
});

bookingSchema.index({
  contactNumber: 1,
});

// Serves the Payout Settlement preview/process aggregation's exact match
// shape: eligible, unclaimed bookings for one vendor up to a cutoff.
bookingSchema.index({
  providerId: 1,
  'settlement.status': 1,
  createdAt: -1,
});

// Reverse lookup for exporting/confirming/cancelling one settlement batch —
// "every booking this settlementId claimed".
bookingSchema.index({
  'settlement.settlementId': 1,
});

// Vehicle overlap check: find active/overlapping bookings by plate number
bookingSchema.index({
  vehicleNumber: 1,
  status: 1,
  startTime: 1,
  endTime: 1,
});

bookingSchema.index({ parkingSpace: 1, 'slot.slotId': 1, startTime: 1 });

// Serves availabilityService occupiedMatch checks during space search
bookingSchema.index({
  parkingSpace: 1,
  status: 1,
  startTime: 1,
  endTime: 1,
});

// Serves provider dashboard analytics, timeframe aggregations, and revenue stats
bookingSchema.index({
  providerId: 1,
  createdAt: -1,
});

bookingSchema.index({
  providerId: 1,
  status: 1,
  paymentStatus: 1,
  createdAt: -1,
});

// Serves 1-minute abandonedBookingWorker query (status=pending, paymentStatus=pending, createdAt <= cutoff)
bookingSchema.index({
  status: 1,
  paymentStatus: 1,
  createdAt: 1,
});

// keep existing model name if already registered
export default mongoose.models.parkfindersecondBooking ||
  mongoose.model('parkfindersecondBooking', bookingSchema);
