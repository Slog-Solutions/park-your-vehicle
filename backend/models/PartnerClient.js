import mongoose from 'mongoose';

const partnerClientSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    code: { type: String, required: true, unique: true, lowercase: true, trim: true },
    apiKeyHash: { type: String, required: true },
    apiSecretHash: { type: String, required: true },
    webhookSigningSecret: { type: String, required: true },
    isActive: { type: Boolean, default: true },
    allowedIps: [{ type: String, trim: true }],
    scopes: [
      {
        type: String,
        enum: ['inventory:read', 'booking:write', 'booking:read', 'payment:write', 'webhook:manage'],
      },
    ],
  },
  { timestamps: true }
);

partnerClientSchema.index({ code: 1 }, { unique: true });

export default mongoose.models.PartnerClient ||
  mongoose.model('PartnerClient', partnerClientSchema);

