import mongoose from "mongoose";

const partnershipBannerSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: true,
      trim: true,
    },

    description: {
      type: String,
      default: "",
    },

    image: {
      type: String, // Cloudinary URL
      required: true,
    },

    isActive: {
      type: Boolean,
      default: true,
    },

    order: {
      type: Number,
      default: 0, // for sorting
    },
  },
  { timestamps: true }
);

partnershipBannerSchema.index({ isActive: 1, order: 1, createdAt: -1 });

export const PartnershipBanner =
  mongoose.models.PartnershipBanner || mongoose.model("PartnershipBanner", partnershipBannerSchema);
