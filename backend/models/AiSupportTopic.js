import mongoose from 'mongoose';

const aiSupportTopicSchema = new mongoose.Schema(
  {
    topicId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
      index: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
    },
    category: {
      type: String,
      enum: ['payment', 'booking', 'parking_issue', 'account', 'general'],
      default: 'general',
      index: true,
    },
    requiresBooking: {
      type: Boolean,
      default: false,
    },
    answer: {
      type: String,
      required: true,
    },
    troubleshootingInstructions: {
      type: String,
      default: '',
    },
    escalationGuidance: {
      type: String,
      default: '',
    },
    isActive: {
      type: Boolean,
      default: true,
      index: true,
    },
    order: {
      type: Number,
      default: 0,
      index: true,
    },
    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
  },
  { timestamps: true }
);

export const AiSupportTopic =
  mongoose.models.AiSupportTopic || mongoose.model('AiSupportTopic', aiSupportTopicSchema);
