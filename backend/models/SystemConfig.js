import mongoose from 'mongoose';

const systemConfigSchema = new mongoose.Schema({
  globalWalkInReservePercent: {
    type: Number,
    default: 10,
    min: 0,
    max: 100
  },
  globalWalkInReserveMinSlots: {
    type: Number,
    default: 1,
    min: 0
  }
}, { timestamps: true });

export default mongoose.models.SystemConfig || mongoose.model('SystemConfig', systemConfigSchema);
