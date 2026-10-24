import mongoose from 'mongoose';

const reservationSchema = new mongoose.Schema({
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'ParkFinderSecondUser',
    required: true,
  },
  parkingSpace: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'ParkfindersecondParkingSpace',
    required: true,
  },
  vehicleType: {
    type: String,
    required: true,
  },
  startTime: {
    type: Date,
    required: true,
  },
  endTime: {
    type: Date,
    required: true,
  },
  status: {
    type: String,
    // slot_claim: short-lived lock on a slot while a walk-in / legacy booking is saved
    // (counted for slot occupancy only, never for capacity)
    enum: ['held_soft', 'held_hard', 'confirmed', 'expired', 'released', 'slot_claim'],
    default: 'held_soft',
  },
  expiresAt: {
    type: Date,
    required: true,
  },
  bookingId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'parkfindersecondBooking',
    default: null,
  },
  razorpayOrderId: {
    type: String,
    default: null,
  },
  // Assigned physical slot (only when the space has a published layout).
  slot: {
    slotId: { type: mongoose.Schema.Types.ObjectId, ref: 'LayoutSlot', default: null },
    code: { type: String, default: null },   // e.g. "L1-A-01"
    label: { type: String, default: null },  // e.g. "A-01"
    levelName: { type: String, default: null },
  },
}, { timestamps: true });

// Index for fast overlap queries
reservationSchema.index({ parkingSpace: 1, startTime: 1, endTime: 1, status: 1 });
// Index for TTL cleanup worker
reservationSchema.index({ expiresAt: 1 });

export const Reservation = mongoose.models.Reservation || mongoose.model('Reservation', reservationSchema);
