import mongoose from 'mongoose';

const fastagSecurityEventSchema = new mongoose.Schema({
  eventType: {
    type: String,
    enum: ['plate_mismatch', 'fastag_mismatch', 'threat_alert', 'manual_override', 'rfid_failed', 'camera_offline', 'barrier_failure', 'unauthorized_access'],
    required: true,
    index: true
  },
  bookingId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'parkfindersecondBooking',
    default: null
  },
  vehicleNumber: {
    type: String,
    default: null
  },
  detectedPlate: {
    type: String,
    default: null
  },
  resolved: {
    type: Boolean,
    default: false
  },
  notes: {
    type: String,
    default: null
  },
  metadata: {
    type: mongoose.Schema.Types.Mixed,
    default: null
  }
}, { timestamps: true });

export const FastagSecurityEvent = mongoose.models.FastagSecurityEvent || mongoose.model('FastagSecurityEvent', fastagSecurityEventSchema);
export default FastagSecurityEvent;
