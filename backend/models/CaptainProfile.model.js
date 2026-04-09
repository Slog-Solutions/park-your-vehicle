import mongoose from "mongoose";

const captainProfileSchema = new mongoose.Schema(
  {
    // 🔗 Reference to User
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "ParkFinderSecondUser",
      required: true,
      unique: true,
    },
    userCode: {
  type: String,
  unique: true,
  index: true,
},
    name:{
      type:String,
      required:true
    },
    email:{
      type:String,
      required:true
    },
    phone:{
      type:String,
      required:true
    },

    // 📞 Contact
    alternatePhone: {
      type: String,
    },
    picture:{
      type:String,
      required:true
    },
    gender:{
      type:String,
      enum:["male","female","other"]
    },
addressAsPerAadhar: {
  address: { type: String, required: true },
  state: { type: String, required: true },
  city: { type: String, required: true },
  pinCode: { type: String, required: true }
},

    // 🆔 Aadhar
    aadharNumber: {
      type: String,
      required: true,
    },

    // 📸 Documents
    documents: {
      aadharFront: {
        type: String,
        required: true,
      },
      aadharBack: {
        type: String,
        required: true,
      },
    },


    // 📜 Terms
    acceptedTerms: {
      type: Boolean,
      required: true,
    },

    businessType: {
      type: String,
      enum: ["registered", "unregistered"],
      required: true,
    },
bankDetails: {
  accountHolderName: {
    type: String,
    required: true,
    trim: true,
  },
  bankName: {
    type: String,
    required: true,
    trim: true,
  },
  accountNumber: {
    type: String,
    required: true,
  },
  ifscCode: {
    type: String,
    required: true,
    uppercase: true,
  },
},

    gstDetails: {
      gstNumber: {
        type: String,
        default: null,
      },
      gstRegisteredNumber:{
        type:String,
        default:null
      },
      gstEmail: {
        type: String,
        default: null,
      },
      gstAddress: {
        type: String,
        default: null,
      },
    },

    // 🅿️ Parking Info (only if unregistered)
    parkName: {
      type: String,
      default: null,
    },

    address: {
      fullAddress: {
        type: String,
        default: null,
      },
      state: {
        type: String,
        default: null,
        index: true,
      },
      city: {
        type: String,
        default: null,
        index: true,
      },
      pinCode: {
        type: String,
        default: null,
      },
    },

    // ✅ Park verification (admin controlled)
    isParkVerified: {
      type: Boolean,
      default: false,
    },

    // 📊 Onboarding status
    onboardingStatus: {
      type: String,
      enum: ["pending", "submitted", "approved", "rejected"],
      default: "submitted",
    },

    // ❌ Rejection reason (if any)
    rejectionReason: {
      type: String,
      default: null,
    },


    // 👨‍💼 Approved by admin
    approvedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "ParkFinderSecondUser",
      default: null,
    },

    approvedAt: {
      type: Date,
      default: null,
    },

    updateRequest: {
  status: {
    type: String,
    enum: ["none", "pending", "approved", "rejected"],
    default: "none",
  },
  requestedData: {
    phone: String,
    alternatePhone:String,
    parkName: String,
    businessType: String,
    gstDetails: {
      gstNumber: String,
      gstEmail: String,
      gstAddress: String,
      gstRegisteredNumber: String,
    },
  },
  requestedAt: Date,
  reviewedAt: Date,
  rejectionReason: String,
},

    // 🕒 Timestamps
    createdAt: {
      type: Date,
      default: Date.now,
    },
  },
  { timestamps: true }
);


// 📌 Indexes (performance)
captainProfileSchema.index({ user: 1 });
captainProfileSchema.index({ businessType: 1 });
captainProfileSchema.index({ onboardingStatus: 1 });


// 🔥 Pre-save validation (IMPORTANT)
captainProfileSchema.pre("save", function (next) {
  // ✅ Registered → GST + Parking BOTH required
  if (this.businessType === "registered") {
    if (!this.gstDetails?.gstNumber) {
      return next(new Error("GST details required for registered business"));
    }

    if (!this.parkName || !this.address?.fullAddress) {
      return next(new Error("Parking details also required for registered business"));
    }
  }

  // ✅ Unregistered → Only Parking required
  if (this.businessType === "unregistered") {
    if (!this.parkName || !this.address?.fullAddress) {
      return next(new Error("Parking name and address required"));
    }
  }

  next();
});

captainProfileSchema.pre("save", async function (next) {
  if (!this.userCode) {
    const base = this.name.toLowerCase().replace(/\s+/g, "");

    let unique = false;
    let generatedCode;

    while (!unique) {
      const random = Math.floor(1000 + Math.random() * 9000);
      generatedCode = `${base}${random}`;

      const exists = await mongoose.models.CaptainProfile.findOne({
        userCode: generatedCode,
      });

      if (!exists) unique = true;
    }

    this.userCode = generatedCode;
  }

  next();
});

const CaptainProfile = mongoose.model(
  "CaptainProfile",
  captainProfileSchema
);

export default CaptainProfile;