import mongoose from 'mongoose';

const reconcilerRunSchema = new mongoose.Schema(
  {
    trigger: {
      type: String,
      enum: ['cron', 'manual'],
      default: 'cron',
    },
    triggeredBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ParkFinderSecondUser',
      default: null,
    },
    status: {
      type: String,
      enum: ['running', 'completed', 'failed'],
      default: 'running',
    },
    startedAt: {
      type: Date,
      default: Date.now,
    },
    finishedAt: {
      type: Date,
      default: null,
    },
    durationMs: {
      type: Number,
      default: 0,
    },
    ordersScanned: {
      type: Number,
      default: 0,
    },
    qrBookingsScanned: {
      type: Number,
      default: 0,
    },
    counts: {
      rescued: { type: Number, default: 0 },
      refunded: { type: Number, default: 0 },
      skipped: { type: Number, default: 0 },
      failed: { type: Number, default: 0 },
      expired: { type: Number, default: 0 },
    },
    error: {
      type: String,
      default: null,
    },
  },
  { timestamps: true }
);

// Auto-prune run history after 30 days while keeping latest-first scans fast.
reconcilerRunSchema.index({ startedAt: 1 }, { expireAfterSeconds: 30 * 24 * 60 * 60 });

export const ReconcilerRun =
  mongoose.models.ReconcilerRun || mongoose.model('ReconcilerRun', reconcilerRunSchema);

