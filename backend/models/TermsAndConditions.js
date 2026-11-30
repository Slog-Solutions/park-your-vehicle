import mongoose from 'mongoose';
import User from './User.js';

const termsAndConditionsSchema = new mongoose.Schema({
  title: {
    type: String,
    required: true,
    trim: true,
  },
  content: {
    type: String,
    required: true,
    trim: true,
  },
  version: {
    type: Number,
    required: true,
    default: 1,
  },
  status: {
    type: String,
    required: true,
    enum: ['draft', 'published'],
    default: 'draft',
  },
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'ParkFinderSecondUser',
    required: true,
  },
  updatedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'ParkFinderSecondUser',
    required: true,
  },
  publishedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'ParkFinderSecondUser',
  },
  publishedAt: {
    type: Date,
  },
  type: {
    type: String,
    required: true,
    enum: ['buyer', 'seller', 'customer_care'],
    default: 'buyer',
  },
}, {
  timestamps: true,
});

termsAndConditionsSchema.index({ status: 1, type: 1 });

export default mongoose.model('TermsAndConditions', termsAndConditionsSchema);
