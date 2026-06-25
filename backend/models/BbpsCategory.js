import mongoose from 'mongoose';

// Stores the KwikAPI service category list (refreshed weekly via cron)
const bbpsCategorySchema = new mongoose.Schema(
  {
    service_name: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      index: true,
    },
    total_operators: {
      type: Number,
      default: 0,
    },
    is_active: {
      type: Boolean,
      default: true,
    },
    last_synced_at: {
      type: Date,
      default: Date.now,
    },
  },
  { timestamps: true }
);

export default mongoose.model('BbpsCategory', bbpsCategorySchema);
