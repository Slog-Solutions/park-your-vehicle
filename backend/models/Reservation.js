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
    enum: ['held_soft', 'held_hard', 'confirmed', 'expired', 'released'],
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
}, { timestamps: true });

// Index for fast overlap queries
reservationSchema.index({ parkingSpace: 1, startTime: 1, endTime: 1, status: 1 });
// Index for TTL cleanup worker
reservationSchema.index({ expiresAt: 1 });

export const Reservation = mongoose.models.Reservation || mongoose.model('Reservation', reservationSchema);
