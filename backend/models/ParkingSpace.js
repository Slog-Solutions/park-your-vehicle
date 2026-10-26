// backend/models/ParkingSpace.js
import mongoose from "mongoose";

// Human-facing unique ID (e.g. "PYV-7F3K9A") — distinct from Mongo's _id, meant to be
// short enough to read over a call and type into search. Crockford-safe alphabet:
// no 0/O or 1/I, so a misread character is never ambiguous between two symbols.
const PARKING_ID_PREFIX = "PYV-";
const PARKING_ID_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
const PARKING_ID_LENGTH = 6;

export function generateParkingId() {
  let code = "";
  for (let i = 0; i < PARKING_ID_LENGTH; i++) {
    code += PARKING_ID_ALPHABET.charAt(Math.floor(Math.random() * PARKING_ID_ALPHABET.length));
  }
  return `${PARKING_ID_PREFIX}${code}`;
}

const parkingSpaceSchema = new mongoose.Schema({
  owner: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "ParkFinderSecondUser",
    required: true,
  },
  approvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'ParkFinderSecondUser' },
  approvedAt: { type: Date },

  // sparse: existing documents don't have this yet (backfilled by
  // scripts/backfillParkingId.js) — a plain unique index would fail to build
  // the moment more than one document has the field missing.
  parkingId: {
    type: String,
    unique: true,
    sparse: true,
    immutable: true,
  },

  title: {
    type: String,
    required: true,
  },
  // Slot assignment once a layout is published:
  //   none   = no physical slots (count-based only, the original behaviour)
  //   manual = buyer may pick a slot (auto-assigned if they don't)
  //   auto   = system always assigns
  slotMode: {
    type: String,
    enum: ['none', 'manual', 'auto'],
    default: 'none',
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

  // Parking Type: government, private, or home
  // Default: private
  parkingType: {
    type: String,
    enum: ['government', 'private', 'home'],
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

parkingSpaceSchema.pre("validate", async function (next) {
  if (this.parkingId) return next();

  // Astronomically unlikely to ever loop (32^6 ≈ 1.07B combinations against a
  // collection that will never be remotely that large), but a cheap collision
  // check here means a duplicate never reaches the DB's unique index at all.
  // If every attempt somehow collided, .save() still fails safely on the
  // unique index below instead of silently storing a duplicate.
  for (let attempt = 0; attempt < 5; attempt++) {
    const candidate = generateParkingId();
    // eslint-disable-next-line no-await-in-loop
    const exists = await this.constructor.exists({ parkingId: candidate });
    if (!exists) {
      this.parkingId = candidate;
      break;
    }
  }
  next();
});

parkingSpaceSchema.index({ location: "2dsphere" });
parkingSpaceSchema.index({ isDeleted: 1, isOnline: 1, status: 1, createdAt: -1 });
parkingSpaceSchema.index({ registrationType: 1, startDateTime: 1, endDateTime: 1 });



parkingSpaceSchema.pre("save", function (next) {
  if (this.address?.zipCode) {
    this.pincodeNumber = Number(this.address.zipCode);
  }
  next();
});

// Prevent OverwriteModelError
export default mongoose.models.ParkfindersecondParkingSpace ||
  mongoose.model("ParkfindersecondParkingSpace", parkingSpaceSchema);