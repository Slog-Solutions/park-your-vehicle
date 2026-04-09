// models/Captain.js
import mongoose from "mongoose";

const captainSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
    },

    name: String,
    email: String,
    phone: String,

    // 📍 AREA CONTROL
    region: String,
    captainAreas: [String],

    pincodeRange: {
      from: Number,
      to: Number,
    },

    // 📄 DOCUMENTS
    documents: {
      panNumber: String,
      panImage: String,
      aadhaarNumber: String,
      aadhaarImage: String,
      selfPhoto: String,
    },

    // 🔐 STATUS
    isVerified: {
      type: Boolean,
      default: false,
    },

    isActive: {
      type: Boolean,
      default: true,
    },

    assignedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { timestamps: true }
);

export default mongoose.model("HiredCaptain", captainSchema);