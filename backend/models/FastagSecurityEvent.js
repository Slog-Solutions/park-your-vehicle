import mongoose from 'mongoose';

const fastagSecurityEventSchema = new mongoose.Schema({
  eventId: {
    type: String,
    required: true,
    unique: true
  },
  type: {
    type: String,
    enum: ['VRN_MISMATCH', 'BLACKLISTED_TAG', 'SIGNATURE_FAILED'],
    required: true
  },
  timestamp: {
    type: Date,
    default: Date.now
  },
  message: {
    type: String,
    required: true
  },
  vehicleNumber: {
    type: String
  },
  resolved: {
    type: Boolean,
    default: false
  }
}, { timestamps: true });

export default mongoose.models.FastagSecurityEvent || mongoose.model('FastagSecurityEvent', fastagSecurityEventSchema);
