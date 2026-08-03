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
    enum: ['pending', 'paid', 'refunded', 'failed'],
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
    enum:['razorpay','cash','fastag'],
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
    default: null,
  },
  refund: {
    type: refundSchema,
    default: () => ({}),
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

// keep existing model name if already registered
export default mongoose.models.parkfindersecondBooking ||
  mongoose.model('parkfindersecondBooking', bookingSchema);
