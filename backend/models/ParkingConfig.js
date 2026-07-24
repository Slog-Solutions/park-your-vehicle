import mongoose from 'mongoose';

const parkingConfigSchema = new mongoose.Schema({
  parkingSpaceId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'ParkfindersecondParkingSpace',
    required: true,
    unique: true,
  },
  walkInReservedPercent: {
    type: Number,
    default: 0,
    min: 0,
    max: 50,
  },
  bufferMinutes: {
    type: Number,
    default: 1,
  },
  graceMinutes: {
    type: Number,
    default: 10,
  },
  earlyCheckinMinutes: {
    type: Number,
    default: 15,
  },
  reservationHoldMinutes: {
    type: Number,
    default: 5,
  },
  extensionAllowed: {
    type: Boolean,
    default: true,
  },
  refundTiers: [{
    hoursBeforeStart: Number,
    refundPercent: Number,
  }],
}, { timestamps: true });

export const ParkingConfig = mongoose.models.ParkingConfig || mongoose.model('ParkingConfig', parkingConfigSchema);
