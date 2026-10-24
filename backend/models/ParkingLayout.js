// backend/models/ParkingLayout.js
// The drawn 2D layout of a parking space (levels + shapes + slot groups).
// `draft` is what the designer autosaves; `published` is what buyers and
// the slot engine use. Slots themselves live in ParkingSlot (generated on
// publish) so bookings can reference a stable slot id.
//
// Elements are stored as plain objects (Mixed) so the editor can add shape
// types later without a migration. The server only reads `id`, `role` and
// `slotGroup` from them; geometry is opaque and rendered by the client.
import mongoose from 'mongoose';

const levelSchema = new mongoose.Schema(
  {
    id: { type: String, required: true },
    name: { type: String, required: true, trim: true, maxlength: 20 },
    order: { type: Number, default: 0 },
    canvas: {
      width: { type: Number, default: 1600 },
      height: { type: Number, default: 1000 },
    },
    // Reserved for future per-level pricing (not used in this release)
    pricingTier: { type: String, default: null },
    elements: { type: [mongoose.Schema.Types.Mixed], default: [] },
  },
  { _id: false }
);

const versionSchema = new mongoose.Schema(
  {
    levels: { type: [levelSchema], default: [] },
    updatedAt: { type: Date, default: null },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'ParkFinderSecondUser', default: null },
  },
  { _id: false }
);

const parkingLayoutSchema = new mongoose.Schema(
  {
    parkingSpace: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ParkfindersecondParkingSpace',
      required: true,
      unique: true,
    },
    draft: { type: versionSchema, default: () => ({ levels: [] }) },
    published: { type: versionSchema, default: null },
    publishedVersion: { type: Number, default: 0 },
    publishedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

export const ParkingLayout =
  mongoose.models.ParkingLayout || mongoose.model('ParkingLayout', parkingLayoutSchema);
export default ParkingLayout;
