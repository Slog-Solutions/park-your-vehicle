// backend/models/ParkingSlot.js
// One physical parking slot, generated when a layout is published.
// `key` is stable across layout edits (elementId:index), so a booking keeps
// pointing at the same slot even if the seller renames the lane prefix.
import mongoose from 'mongoose';

const parkingSlotSchema = new mongoose.Schema(
  {
    parkingSpace: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ParkfindersecondParkingSpace',
      required: true,
    },
    key: { type: String, required: true }, // `${elementId}:${index}`
    levelId: { type: String, required: true },
    levelName: { type: String, required: true },
    levelOrder: { type: Number, default: 0 },
    groupId: { type: String, required: true }, // layout element id
    index: { type: Number, required: true }, // position inside the group
    label: { type: String, required: true }, // e.g. "A-01"
    code: { type: String, required: true }, // e.g. "L1-A-01" (unique per space)
    vehicleType: {
      type: String,
      enum: ['twoWheeler', 'fourWheeler', 'heavyWheeler'],
      required: true,
    },
    tags: { type: [String], default: [] }, // ev, accessible, covered, vip …
    isActive: { type: Boolean, default: true }, // false = removed from layout (kept for history)
    // Extension points — not used in this release
    pricingTier: { type: String, default: null },
    sensorId: { type: String, default: null },
  },
  { timestamps: true }
);

parkingSlotSchema.index({ parkingSpace: 1, key: 1 }, { unique: true });
parkingSlotSchema.index({ parkingSpace: 1, isActive: 1, vehicleType: 1, levelOrder: 1, code: 1 });

// Model/collection deliberately NOT named "ParkingSlot"/"parkingslots": the
// shared database already has a different slot system in `parkingslots`
// (uuid/levelUuid/zoneUuid documents with a unique uuid index).
export const ParkingSlot =
  mongoose.models.LayoutSlot || mongoose.model('LayoutSlot', parkingSlotSchema, 'layoutslots');
export default ParkingSlot;
