import mongoose from 'mongoose';

const partnerWebhookSubscriptionSchema = new mongoose.Schema(
  {
    partnerClient: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'PartnerClient',
      required: true,
      index: true,
    },
    url: { type: String, required: true, trim: true },
    events: [{ type: String, trim: true }],
    isActive: { type: Boolean, default: true },
    secretOverride: { type: String, default: null },
  },
  { timestamps: true }
);

export default mongoose.models.PartnerWebhookSubscription ||
  mongoose.model('PartnerWebhookSubscription', partnerWebhookSubscriptionSchema);

