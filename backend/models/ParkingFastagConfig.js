import mongoose from 'mongoose';

const parkingFastagConfigSchema = new mongoose.Schema({
  parkingSpaceId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'ParkingSpace',
    required: true,
    unique: true
  },
  parkingSpaceName: {
    type: String,
    required: true
  },
  fastagEnabled: {
    type: Boolean,
    default: false
  },
  entryReader: {
    type: Boolean,
    default: true
  },
  exitReader: {
    type: Boolean,
    default: true
  },
  entryCamera: {
    type: Boolean,
    default: true
  },
  exitCamera: {
    type: Boolean,
    default: true
  },
  boomBarrier: {
    type: Boolean,
    default: true
  },
  pricingRule: {
    type: String,
    default: 'Standard'
  }
}, { timestamps: true });

export default mongoose.models.ParkingFastagConfig || mongoose.model('ParkingFastagConfig', parkingFastagConfigSchema);
