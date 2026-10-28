import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { OPERATOR_PERMISSION_KEYS } from '../constants/operatorPermissions.js';




const userSchema = new mongoose.Schema({
  // Existing fields...
  email: {
    type: String,
    required: function () {
      return !this.phone && this.role !== 'operator'; // email required only if no phone (operators log in by username)
    },
    unique: true,
    lowercase: true,
    sparse: true,
  },

  name: {
    type: String,
    required: function () {
      return !this.phone;
    },
  },
  phone: {
    type: String,
    default: null,
  },
  phoneVerified: {
    type: Boolean,
    default: false,
  },
  onlineStatus: {
    type: Boolean,
    default: false,
  },
  firebaseUid: {
    type: String,
    unique: true,
    sparse: true
  },
  password: {
    type: String,
    required: function () {
      return !this.firebaseUid && !this.phone && !this.appleUid && !this.googleId;
    }
  },
  otp: String,
  otpExpire: Date,
  googleId: {
    type: String,
    sparse: true,
  },
  appleUid: {
    type: String,
    unique: true,
    sparse: true
  },
  isVerified: {
    type: Boolean,
    default: false,
  },
  onBoarding: {
    type: Boolean,
    default: false
  },
  termsAccepted: {
    type: Boolean,
    default: false,
  },

  termsAcceptedAt: {
    type: Date,
    default: null,
  },
  isCaptain:
  {
    type: Boolean, default: false,
  },
  isCaptainHired: {
    type: Boolean,
    default: false
  },
  isApppliedForCaptain: {
    type: Boolean,
    default: false
  },
  captainAreas:
    [{ type: String }],
  region: {
    type: String,
    trim: true,
    lowercase: true,
    default: null,
  },

  isAdmin: {
    type: Boolean,
    default: false,
  },
  isSuperAdmin: {
    type: Boolean,
    default: false
  },

  // Payout Settlement — how many days a superadmin's payout run should
  // leave this vendor's most recent bookings unclaimed by default (see
  // payoutSettlement.service.js's resolveWindow — a shorter window gives
  // cancellation/refund windows time to resolve before money is
  // committed). Purely a DEFAULT: the superadmin's payout modal
  // pre-selects this per vendor but can still override it per run.
  // Also shown to the vendor themselves ("your balance clears every N
  // days") on their balance page, purely for communicating expectations —
  // does not drive any automated/scheduled payout on its own.
  payoutSettings: {
    scheduleDays: { type: Number, default: 7, min: 1, max: 30 },
    // Filled in by the vendor themselves (see /payouts/seller/bank-details)
    // so the superadmin's settlement Excel export can carry real transfer
    // details instead of the vendor's name/email/phone alone. All optional
    // at the schema level — a vendor who hasn't filled this in yet simply
    // exports with blank columns, not a validation error blocking payouts
    // for everyone else.
    bankDetails: {
      accountHolderName: { type: String, trim: true, default: null },
      accountNumber: { type: String, trim: true, default: null },
      ifscCode: { type: String, trim: true, uppercase: true, default: null },
      bankName: { type: String, trim: true, default: null },
      upiId: { type: String, trim: true, default: null },
      updatedAt: { type: Date, default: null },
    },
  },

  isPolice: {
    type: Boolean,
    default: false,
    index: true,
  },

  policeData: {
    badgeId: { type: String, default: null },
    status: {
      type: String,
      enum: ['available', 'patrolling', 'busy', 'offline'],
      default: 'available',
    },
    lastLocation: {
      type: { type: String, enum: ['Point'], default: 'Point' },
      coordinates: { type: [Number], default: [0, 0] }, // [longitude, latitude]
    },
    lastLocationAt: { type: Date, default: null },
  },

  // Add below region or anywhere logical

  userAddress: {
    fullAddress: { type: String, default: null },
    city: { type: String, default: null },
    state: { type: String, default: null },
    pincode: { type: String, default: null },
  },

  userAddressStatus: {
    type: Boolean,
    default: false, // false until user adds address
  },

  role: {
    type: String,
    enum: ["buyer", "seller", "none", "operator", "customer", "customer_care", "customercare"],
    default: "none",
    index: true
  },

  // ── Operator (seller-managed staff login) ──
  // Operators never have a top-level email/phone so they cannot sign in via
  // Google/Firebase/phone-OTP; only username + password.
  username: { type: String, trim: true, lowercase: true, unique: true, sparse: true },
  operatorOf: { type: mongoose.Schema.Types.ObjectId, ref: "ParkFinderSecondUser", default: null, index: true },
  operatorPermissions: { type: [{ type: String, enum: OPERATOR_PERMISSION_KEYS }], default: undefined },
  mustChangePassword: { type: Boolean, default: false },
  tokenVersion: { type: Number, default: 0 },
  operatorProfile: {
    contactEmail: { type: String, trim: true, lowercase: true, default: null },
    contactPhone: { type: String, trim: true, default: null },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "ParkFinderSecondUser", default: null },
    updatedAt: { type: Date, default: null },
    lastLoginAt: { type: Date, default: null },
    deactivatedAt: { type: Date, default: null },
    deactivatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "ParkFinderSecondUser", default: null },
    deactivationReason: { type: String, default: null },
  },

  // for disable user
  isActive: {
    type: Boolean,
    default: true, // true = active, false = disabled
  },

  disabledAt: {
    type: Date,
    default: null,
  },

  disabledUntil: {
    type: Date,
    default: null,
  },

  disableReason: {
    type: String,
    default: null,
  },

  disableRequest: {
    status: {
      type: String,
      enum: ["none", "pending", "approved", "rejected"],
      default: "none"
    },
    reason: String,
    requestedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "ParkFinderSecondUser"
    },
    requestedAt: Date,
    disableHours: Number
  },

  verificationToken: String,
  verificationExpire: Date,
  resetPasswordToken: String,
  resetPasswordExpire: Date,
  kycStatus: {
    type: String,
    enum: ["pending", "submitted", "approved", "rejected"],
    default: "pending"
  },

  kycMethod: {
    type: String,
    enum: ["drivingLicense", "digilocker"],
    default: null
  },

  kycSubmittedAt: {
    type: Date,
    default: null
  },

  kycApprovedAt: {
    type: Date,
    default: null
  },

  kycApprovedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "ParkFinderSecondUser",
    default: null
  },

  kycData: {

    // Option 1 — Driving License
    drivingLicense: {
      fullName: String,
      licenseNumber: String,
      dob: String,
      bloodGroup: String,

      validFrom: Date,
      validTo: Date,

      fatherName: String,

      gender: {
        type: String,
        enum: ["male", "female", "other"]
      },

      rto: String,

      address: String
    },

    // Option 2 — DigiLocker
    digilocker: {
      // keep flexible for future
      documentId: String,
      verified: Boolean,
      fetchedData: {
        type: mongoose.Schema.Types.Mixed,
        default: {}
      }
    }

  },
  isAdharNumberGiven: {
    type: Boolean,
    default: false,
  },
  adharNumber: {
    type: String,
  },
  vehicles: [
    {
      vehicleType: { type: String, enum: ["twoWheeler", "fourWheeler", "heavyWheeler"] },
      make: { type: String, required: true },
      model: { type: String, required: true },
      year: { type: Number, required: true },
      licensePlate: {
        type: String,
        required: true,
        uppercase: true,
        trim: true
      },
      chassisNumber: String,
      registrationDate: Date,
    },
  ],

  //deleted data

  isDeletedAccount: {
    type: Boolean,
    default: false
  },

  deletedAt: {
    type: Date,
    default: null
  },

  deletedReason: {
    type: String,
    default: null
  },

  deletedSnapshot: {
    type: Object,
    default: null
  },

  // support system references

  tickets: [
    {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Ticket"
    }
  ],

  activeTicket: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Ticket",
    default: null
  },

  lastSupportMessageAt: {
    type: Date,
    default: null
  },

  supportStats: {
    totalTickets: {
      type: Number,
      default: 0
    },

    openTickets: {
      type: Number,
      default: 0
    },

    resolvedTickets: {
      type: Number,
      default: 0
    },

    totalCalls: {
      type: Number,
      default: 0
    }
  },

  createdAt: {
    type: Date,
    default: Date.now,
  },
});


userSchema.pre("save", function (next) {

  if (!this.isModified("vehicles")) {
    return next();
  }

  const plates = this.vehicles.map(v =>
    v.licensePlate
      ?.toUpperCase()
      .replace(/\s+/g, '')
  );

  const uniquePlates = new Set(plates);

  if (plates.length !== uniquePlates.size) {
    return next(
      new Error(
        "Duplicate vehicle number not allowed in same account"
      )
    );
  }

  next();
});

// Password hash middleware
userSchema.pre('save', async function (next) {
  if (this.isModified('password')) {
    this.password = await bcrypt.hash(this.password, 10);
  }
  next();
});

userSchema.methods.comparePassword = async function (candidatePassword) {
  // console.log("candidate password : ", candidatePassword)
  // console.log("stored password : ", this.password)

  return bcrypt.compare(candidatePassword, this.password);
};

// add this method  it auto enable when time period over for expired
userSchema.methods.checkAndRestoreStatus = function () {
  if (!this.disabledUntil) return false;

  const now = new Date();
  const until = new Date(this.disabledUntil); // ✅ FORCE DATE

  console.log("NOW:", now);
  console.log("UNTIL:", until);
  console.log("NOW:", new Date().toISOString());
  console.log("UNTIL:", new Date(this.disabledUntil).toISOString());
  console.log("NOW > UNTIL:", new Date() > new Date(this.disabledUntil));

  if (now > until) {
    this.isActive = true;
    this.disabledUntil = null;
    this.disabledAt = null;
    this.disableReason = null;

    if (this.disableRequest) {
      this.disableRequest.status = "none";
    }

    return true;
  }

  return false;
};

userSchema.virtual("supportTickets", {
  ref: "Ticket",
  localField: "_id",
  foreignField: "userId"
});



// userSchema.index({ email: 1 });
userSchema.index({ isCaptain: 1 });
userSchema.index({ kycStatus: 1 });
userSchema.index({ "kycData.state": 1 });
userSchema.index({ "kycData.city": 1 });
userSchema.index({ region: 1 });
userSchema.index({ isPolice: 1 });
userSchema.index({ operatorOf: 1, role: 1, isDeletedAccount: 1 });
userSchema.index({ "policeData.lastLocation": "2dsphere" });

const User = mongoose.model('ParkFinderSecondUser', userSchema);
export default User