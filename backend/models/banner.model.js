import mongoose from "mongoose";

const bannerSchema = new mongoose.Schema(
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
      default: 0, // for sorting (slider order)
    },
  },
  { timestamps: true }
);

bannerSchema.index({ isActive: 1, order: 1, createdAt: -1 });

export const Banner =
  mongoose.models.Banner || mongoose.model("Banner", bannerSchema);