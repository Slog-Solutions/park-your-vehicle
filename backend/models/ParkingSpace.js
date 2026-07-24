// backend/models/ParkingSpace.js
import mongoose from "mongoose";

const parkingSpaceSchema = new mongoose.Schema({
  owner: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "ParkFinderSecondUser",
    required: true,
  },
  approvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'ParkFinderSecondUser' },
  approvedAt: { type: Date },

  title: {
    type: String,
    required: true,
  },
  // per-space online & soft-delete fields
  isOnline: {
    type: Boolean,
    default: false,
  },
  region: { type: String, index: true, trim: true, lowercase: true },
  isDeleted: {
    type: Boolean,
    default: false,
  },
  deletedAt: {
    type: Date,
    default: null,
  },

  description: String,
  location: {
    type: {
      type: String,
      enum: ["Point"],
      required: true,
    },
    coordinates: {
      type: [Number], // [longitude, latitude]
      required: true,
    },
  },
  address: {
    street: String,
    city: String,
    state: String,
    zipCode: String,
    country: String,
  },
  // for range to give captain
  pincodeNumber: {
  type: Number,
  index: true
},
  totalSpots: {
    type: Number,
    required: true,
    default: 1
  },
  // current available spots
  availableSpots: {
    type: Number,
    required: true,
    default: 1
  },
  walkInReservePercent: {
    type: Number,
    default: null, // null means it falls back to global SystemConfig
    min: 0,
    max: 100
  },
  vehicleSpots: {
  twoWheeler: { type: Number, default: 0 },
  fourWheeler: { type: Number, default: 0 },
  heavyWheeler: { type: Number, default: 0 }
},

availableVehicleSpots: {
  twoWheeler: { type: Number, default: 0 },
  fourWheeler: { type: Number, default: 0 },
  heavyWheeler: { type: Number, default: 0 }
},

  lateFeePerHour:{
    type:Number,
    default:0
  },

pricing: {
  hourly: {
    twoWheeler: {
      slabs: [
        {
          fromHour: {
            type: Number,
            required: true,
            min: 0
          },
          toHour: {
            type: Number,
            required: true,
            min: 0
          },
          price: {
            type: Number,
            required: true,
            min: 0
          },
          type: {
            type: String,
            enum: ["fixed", "increment"],
            required: true
          }
        }
      ]
    },

    fourWheeler: {
      slabs: [
        {
          fromHour: { type: Number, required: true, min: 0 },
          toHour: { type: Number, required: true, min: 0 },
          price: { type: Number, required: true, min: 0 },
          type: {
            type: String,
            enum: ["fixed", "increment"],
            required: true
          }
        }
      ]
    },

    heavyWheeler: {
      slabs: [
        {
          fromHour: { type: Number, required: true, min: 0 },
          toHour: { type: Number, required: true, min: 0 },
          price: { type: Number, required: true, min: 0 },
          type: {
            type: String,
            enum: ["fixed", "increment"],
            required: true
          }
        }
      ]
    }
  },

  day: {
    twoWheeler: { type: Number, min: 0 },
    fourWheeler: { type: Number, min: 0 },
    heavyWheeler: { type: Number, min: 0 }
  },

  pass: {
    weekly: {
      twoWheeler: { type: Number, min: 0 },
      fourWheeler: { type: Number, min: 0 },
      heavyWheeler: { type: Number, min: 0 }
    },
    monthly: {
      twoWheeler: { type: Number, min: 0 },
      fourWheeler: { type: Number, min: 0 },
      heavyWheeler: { type: Number, min: 0 }
    }
  }
},

pricingOverrides: [
  {
    type: {
      type: String,
      enum: ["date_range", "day_of_week"],
      required: true
    },

    // optional (for date range)
    startDateTime: Date,
    endDateTime: Date,

    // optional (for day-wise)
    daysOfWeek: [Number],

    pricing: {
      hourly: Object,
      day: Object,
      pass: Object
    }
  }
],
  // NEW: discount percentage (0-100)
  discount: {
    type: Number,
    default: 0,
    min: 0,
    max: 100,
  },

  // Pink Parking — exclusively for women
  // Seller sets true when listing a women-only parking space.
  // In search: hidden from male users. In seller dashboard: always visible with pink badge.
  pinkParking: {
    type: Boolean,
    default: false,
    index: true,
  },

  // Parking Type: government or private
  // Default: private
  parkingType: {
    type: String,
    enum: ['government', 'private'],
    default: 'private',
    index: true,
  },
  availability: [
    {
      date: Date,
      slots: [
        {
          startTime: Date,
          endTime: Date,
          isBooked: {
            type: Boolean,
            default: false,
          },
        },
      ],
    },
  ],
  amenities: [
    {
      type: String,
      enum: ["covered", "security", "charging", "cctv", "wheelchair","concrete_surface","open_land","valet_parking"],
    },
  ],
  // availableSpots: {
  //   type: Number,
  // },
  photos: [{
    type: String
  }],
  cloudinaryPublicIds: [{  // Added for Cloudinary deletion support
    type: String
  }],
  rating: {
    type: Number,
    min: 0,
    max: 5,
    default: 0,
  },
  reviews: [
    {
      user: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "ParkFinderSecondUser",
      },
      rating: Number,
      comment: String,
      createdAt: {
        type: Date,
        default: Date.now,
      },
    },
  ],
  status: {
    type: String,
    enum: ['submitted', 'pending', 'approved', 'rejected', 'active', 'inactive'],
    default: 'pending',
  },

  registrationType:{
    type:String,
    enum:["permanent","duration"],
    default:"permanent"
  },
startDateTime: {
  type: Date,
},

endDateTime: {
  type: Date,
},

slotOverrides: [
  {
    type: {
      type: String,
      enum: ["date_range", "day_of_week"],
      default: "date_range"
    },

    startDateTime: Date,
    endDateTime: Date,

    daysOfWeek: [Number], // NEW

    totalSpots: Number
  }
],
  isExpired:{
    type:Boolean,
    default:false
  },

  createdAt: {
    type: Date,
    default: Date.now,
  },
},
{
  toJSON: { virtuals: true },
  toObject: { virtuals: true },
});

parkingSpaceSchema.index({ location: "2dsphere" });

// High-throughput query optimizations:
// 1. Host space management & admin listing queries
parkingSpaceSchema.index({
  owner: 1,
  isDeleted: 1,
  createdAt: -1,
});

// 2. Filtered search (Pink Parking / active spaces)
parkingSpaceSchema.index({
  pinkParking: 1,
  isDeleted: 1,
  isExpired: 1,
});

// 3. City and parking type filtering
parkingSpaceSchema.index({
  "address.city": 1,
  parkingType: 1,
  isDeleted: 1,
});

// Virtual: discountedPrice based on pricePerHour and discount
parkingSpaceSchema.virtual('discountedPrice').get(function() {
  const price = Number(this.pricePerHour || 0);
  const discount = Number(this.discount || 0);
  const dp = price * (1 - discount / 100);
  return Number(dp.toFixed(2));
});

parkingSpaceSchema.pre("save", function (next) {
  if (this.address?.zipCode) {
    this.pincodeNumber = Number(this.address.zipCode);
  }
  next();
});

// Prevent OverwriteModelError
export default mongoose.models.ParkfindersecondParkingSpace ||
  mongoose.model("ParkfindersecondParkingSpace", parkingSpaceSchema);