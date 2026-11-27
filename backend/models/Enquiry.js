import crypto from 'crypto';
import mongoose from 'mongoose';

export const ENQUIRY_TYPES = ['seller', 'buyer'];
export const ENQUIRY_STATUSES = ['new', 'in_review', 'resolved', 'closed'];
export const ENQUIRY_PRIORITIES = ['low', 'medium', 'high', 'urgent'];
export const ENQUIRY_SOURCES = ['main_page', 'navbar', 'seller_home', 'help_page', 'enquiry_page'];

export const SELLER_ENQUIRY_CATEGORIES = [
  'first_enquiry',
  'onboarding_kyc',
  'payout_settlement',
  'booking_operations',
  'technical_issue',
  'general',
];

export const BUYER_ENQUIRY_CATEGORIES = [
  'booking_issue',
  'payment_refund',
  'parking_access',
  'account_vehicle',
  'technical_issue',
  'general',
];

const enquiryHistorySchema = new mongoose.Schema(
  {
    action: { type: String, required: true },
    performedBy: {
      userId: { type: mongoose.Schema.Types.ObjectId, ref: 'ParkFinderSecondUser', default: null },
      userName: { type: String, default: null },
      role: { type: String, default: null },
    },
    fromStatus: { type: String, default: null },
    toStatus: { type: String, default: null },
    details: { type: String, default: null },
    timestamp: { type: Date, default: Date.now },
  },
  { _id: false }
);

const generateEnquiryNumber = async (date = new Date()) => {
  const d = new Date(date);
  const yyyy = d.getUTCFullYear();
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(d.getUTCDate()).padStart(2, '0');
  const dateStr = `${yyyy}${mm}${dd}`;
  const charset = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

  for (let attempt = 0; attempt < 15; attempt++) {
    let suffix = '';
    const randomBytes = crypto.randomBytes(6);
    for (let i = 0; i < 5; i++) {
      suffix += charset[randomBytes[i] % charset.length];
    }
    const candidate = `ENQ-${dateStr}-${suffix}`;
    if (mongoose.connection?.readyState === 1) {
      const exists = await Enquiry.exists({ enquiryNumber: candidate });
      if (!exists) return candidate;
    } else {
      return candidate;
    }
  }

  const timeSuffix = Date.now().toString(36).toUpperCase().slice(-5);
  return `ENQ-${dateStr}-${timeSuffix}`;
};

const enquirySchema = new mongoose.Schema(
  {
    enquiryNumber: {
      type: String,
      unique: true,
      sparse: true,
      index: true,
      trim: true,
    },
    enquiryType: {
      type: String,
      enum: ENQUIRY_TYPES,
      required: true,
      index: true,
    },
    category: {
      type: String,
      required: true,
      trim: true,
      default: 'general',
    },
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },
    email: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      maxlength: 160,
    },
    phone: {
      type: String,
      trim: true,
      default: '',
      maxlength: 30,
    },
    city: {
      type: String,
      trim: true,
      default: '',
      maxlength: 100,
    },
    referenceId: {
      type: String,
      trim: true,
      default: '',
      maxlength: 120,
    },
    subject: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200,
    },
    message: {
      type: String,
      required: true,
      trim: true,
      maxlength: 3000,
    },
    status: {
      type: String,
      enum: ENQUIRY_STATUSES,
      default: 'new',
      index: true,
    },
    priority: {
      type: String,
      enum: ENQUIRY_PRIORITIES,
      default: 'medium',
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ParkFinderSecondUser',
      default: null,
      index: true,
    },
    userRole: {
      type: String,
      trim: true,
      default: 'guest',
    },
    source: {
      type: String,
      enum: ENQUIRY_SOURCES,
      default: 'main_page',
    },
    adminNotes: {
      type: String,
      trim: true,
      default: '',
      maxlength: 2000,
    },
    resolutionSummary: {
      type: String,
      trim: true,
      default: '',
      maxlength: 2000,
    },
    reviewedBy: {
      userId: { type: mongoose.Schema.Types.ObjectId, ref: 'ParkFinderSecondUser', default: null },
      userName: { type: String, default: null },
      role: { type: String, default: null },
    },
    resolvedAt: {
      type: Date,
      default: null,
    },
    history: {
      type: [enquiryHistorySchema],
      default: [],
    },
  },
  { timestamps: true }
);

enquirySchema.index({ enquiryType: 1, status: 1, createdAt: -1 });
enquirySchema.index({ status: 1, createdAt: -1 });
enquirySchema.index({ email: 1, createdAt: -1 });
enquirySchema.index({ createdAt: -1 });

enquirySchema.pre('save', async function (next) {
  if (!this.enquiryNumber) {
    try {
      this.enquiryNumber = await generateEnquiryNumber(this.createdAt || new Date());
    } catch (err) {
      return next(err);
    }
  }
  next();
});

export const Enquiry = mongoose.models.Enquiry || mongoose.model('Enquiry', enquirySchema);
export default Enquiry;
