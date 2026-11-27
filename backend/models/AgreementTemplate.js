import mongoose from 'mongoose';

const clauseSchema = new mongoose.Schema(
  {
    heading: { type: String, trim: true, maxlength: 200, default: '' },
    body: { type: String, trim: true, maxlength: 6000, default: '' },
  },
  { _id: false }
);

const agreementTemplateSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 150 },
    description: { type: String, trim: true, maxlength: 500, default: '' },
    // System templates ship with the code (read-only; duplicate to customise).
    isSystem: { type: Boolean, default: false },
    slug: { type: String, trim: true, unique: true, sparse: true },
    systemVersion: { type: Number, default: 0 },
    isActive: { type: Boolean, default: true },
    defaults: {
      termMonths: { type: Number, min: 1, max: 120, default: 12 },
      noticePeriodDays: { type: Number, min: 0, max: 365, default: 30 },
    },
    clauses: { type: [clauseSchema], default: [] },
    version: { type: Number, default: 1 },
    forkedFrom: { type: mongoose.Schema.Types.ObjectId, ref: 'AgreementTemplate' },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'ParkFinderSecondUser' },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'ParkFinderSecondUser' },
  },
  { timestamps: true }
);

export default mongoose.models.AgreementTemplate || mongoose.model('AgreementTemplate', agreementTemplateSchema);
