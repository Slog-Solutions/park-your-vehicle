// backend/models/SlotBlock.js
// A slot taken out of service for a time range (maintenance, VIP, closure).
// Blocked slots are never assigned to bookings during the block.
import mongoose from 'mongoose';

const slotBlockSchema = new mongoose.Schema(
  {
    parkingSpace: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ParkfindersecondParkingSpace',
      required: true,
    },
    slot: { type: mongoose.Schema.Types.ObjectId, ref: 'LayoutSlot', required: true },
    // Copied from the slot so capacity counts don't need a join
    vehicleType: { type: String, enum: ['twoWheeler', 'fourWheeler', 'heavyWheeler'], required: true },
    start: { type: Date, required: true },
    end: { type: Date, required: true },
    reason: { type: String, trim: true, maxlength: 200, default: null },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'ParkFinderSecondUser', default: null },
  },
  { timestamps: true }
);

slotBlockSchema.index({ parkingSpace: 1, start: 1, end: 1 });
slotBlockSchema.index({ slot: 1, start: 1, end: 1 });

export const SlotBlock = mongoose.models.SlotBlock || mongoose.model('SlotBlock', slotBlockSchema);
export default SlotBlock;
