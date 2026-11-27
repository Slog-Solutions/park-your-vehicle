import mongoose from 'mongoose';

const { Schema } = mongoose;

export const LIVE_STATUSES = ['draft', 'sent', 'accepted', 'notice_given'];

const clauseSchema = new Schema(
  {
    heading: { type: String, trim: true, maxlength: 200, default: '' },
    body: { type: String, trim: true, maxlength: 6000, default: '' },
  },
  { _id: false }
);

const historySchema = new Schema(
  {
    at: { type: Date, default: Date.now },
    by: { type: Schema.Types.ObjectId, ref: 'ParkFinderSecondUser' },
    action: { type: String, required: true },
    note: { type: String, maxlength: 1000 },
  },
  { _id: false }
);

const agreementSchema = new Schema(
  {
    number: { type: String, unique: true, index: true },
    space: { type: Schema.Types.ObjectId, ref: 'ParkfindersecondParkingSpace', required: true, index: true },
    owner: { type: Schema.Types.ObjectId, ref: 'ParkFinderSecondUser', required: true, index: true },
    createdBy: { type: Schema.Types.ObjectId, ref: 'ParkFinderSecondUser', required: true },
    // Lower-cased region/city/state of the space, so region-bound captains can be scoped (see utils/captainRegion.js).
    regionKeys: { type: [String], index: true, default: [] },

    template: {
      id: { type: Schema.Types.ObjectId, ref: 'AgreementTemplate' },
      name: String,
      version: Number,
    },
    title: { type: String, trim: true, maxlength: 200, default: 'Partner Agreement' },
    clauses: { type: [clauseSchema], default: [] },

    terms: {
      termMonths: { type: Number, min: 1, max: 120, default: 12 },
      noticePeriodDays: { type: Number, min: 0, max: 365, default: 30 },
      // Set when the partner accepts; until then documents say "date of acceptance".
      startDate: Date,
      endDate: Date,
    },

    // Free-text commercial terms, snapshotted from the revenue config when the draft is created
    // and editable by the captain. They are what the document actually says.
    commercial: {
      commission: { type: String, trim: true, maxlength: 400, default: '' },
      settlementCycle: { type: String, trim: true, maxlength: 200, default: '' },
      holdPeriod: { type: String, trim: true, maxlength: 200, default: '' },
      minWithdrawal: { type: String, trim: true, maxlength: 200, default: '' },
      gst: { type: String, trim: true, maxlength: 400, default: '' },
      lateExit: { type: String, trim: true, maxlength: 400, default: '' },
    },

    // Company details frozen at creation so later profile edits never alter a sent document.
    company: {
      legalName: String,
      brandName: String,
      gstin: String,
      address: String,
      email: String,
      phone: String,
      signatoryName: String,
      signatoryTitle: String,
      jurisdiction: String,
    },

    // Proforma: partner identity. Only the LAST 4 digits of Aadhaar are ever stored.
    seller: {
      aadhaarName: { type: String, trim: true, maxlength: 100, default: '' },
      aadhaarLast4: { type: String, match: /^\d{4}$/ },
      fatherName: { type: String, trim: true, maxlength: 100, default: '' },
      address: { type: String, trim: true, maxlength: 400, default: '' },
      phone: { type: String, trim: true, maxlength: 30, default: '' },
      email: { type: String, trim: true, lowercase: true, maxlength: 200, default: '' },
      businessType: { type: String, trim: true, maxlength: 50, default: '' },
      gstin: { type: String, trim: true, uppercase: true, maxlength: 20, default: '' },
      entityName: { type: String, trim: true, maxlength: 200, default: '' },
    },

    spaceSnapshot: {
      title: String,
      address: String,
      parkingId: String,
      totalSpots: Number,
    },

    // draft -> sent -> accepted | declined ; sent|declined -> draft (withdraw) ;
    // accepted -> notice_given -> terminated
    status: {
      type: String,
      enum: ['draft', 'sent', 'accepted', 'declined', 'notice_given', 'terminated'],
      default: 'draft',
      index: true,
    },
    version: { type: Number, default: 1 },

    delivery: {
      sentAt: Date,
      sentTo: String,
      sentBy: { type: Schema.Types.ObjectId, ref: 'ParkFinderSecondUser' },
      sendCount: { type: Number, default: 0 },
      lastError: String,
      viewedAt: Date,
      sentHash: String,
    },

    acceptance: {
      at: Date,
      signatureName: String,
      ip: String,
      userAgent: String,
      hash: String,
    },
    decline: { at: Date, reason: { type: String, maxlength: 1000 } },
    notice: {
      givenAt: Date,
      reason: { type: String, maxlength: 1000 },
      effectiveAt: Date,
    },

    history: { type: [historySchema], default: [] },

    // Set only while the agreement is live; the sparse unique index guarantees one
    // live agreement per space even under concurrent requests.
    liveSpaceKey: { type: String, unique: true, sparse: true },
  },
  { timestamps: true }
);

agreementSchema.index({ owner: 1, status: 1 });

agreementSchema.pre('save', function (next) {
  this.liveSpaceKey = LIVE_STATUSES.includes(this.status) ? String(this.space) : undefined;
  next();
});

export default mongoose.models.Agreement || mongoose.model('Agreement', agreementSchema);
