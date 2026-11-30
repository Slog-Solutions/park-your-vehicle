import mongoose from 'mongoose';

/**
 * Single-document company profile used on every agreement
 * (legal name, GSTIN, registered office, authorised signatory, court jurisdiction).
 * Edited by admins only; captains read it.
 */
const agreementSettingsSchema = new mongoose.Schema(
  {
    key: { type: String, default: 'default', unique: true },
    company: {
      legalName: { type: String, trim: true, maxlength: 200, default: 'KIWI FOUNDATION' },
      brandName: { type: String, trim: true, maxlength: 100, default: 'Park Your Vehicle' },
      gstin: { type: String, trim: true, uppercase: true, maxlength: 20, default: '05AAKCK1274H1ZK' },
      registeredAddress: { type: String, trim: true, maxlength: 500, default: '' },
      email: { type: String, trim: true, lowercase: true, maxlength: 200, default: '' },
      phone: { type: String, trim: true, maxlength: 30, default: '' },
      signatoryName: { type: String, trim: true, maxlength: 100, default: '' },
      signatoryTitle: { type: String, trim: true, maxlength: 100, default: 'Authorised Signatory' },
      jurisdictionCity: { type: String, trim: true, maxlength: 100, default: '' },
    },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'ParkFinderSecondUser' },
  },
  { timestamps: true }
);

export default mongoose.models.AgreementSettings || mongoose.model('AgreementSettings', agreementSettingsSchema);
