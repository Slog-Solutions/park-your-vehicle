import mongoose from 'mongoose';

const partnerIdempotencySchema = new mongoose.Schema(
  {
    partnerClient: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'PartnerClient',
      required: true,
      index: true,
    },
    route: { type: String, required: true, index: true },
    key: { type: String, required: true },
    requestHash: { type: String, required: true },
    responseBody: { type: mongoose.Schema.Types.Mixed, default: null },
    statusCode: { type: Number, default: 200 },
    resourceId: { type: String, default: null },
    expiresAt: {
      type: Date,
      default: () => new Date(Date.now() + 1000 * 60 * 60 * 24 * 7),
    },
  },
  { timestamps: true }
);

partnerIdempotencySchema.index({ partnerClient: 1, route: 1, key: 1 }, { unique: true });
partnerIdempotencySchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export default mongoose.models.PartnerIdempotency ||
  mongoose.model('PartnerIdempotency', partnerIdempotencySchema);

