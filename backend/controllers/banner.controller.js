import { Banner } from "../models/banner.model.js";
import cloudinary from "../config/cloudinary.js";
import streamifier from "streamifier";
import { getRedisClient } from "../config/redis.js";

// Helper to clear banner cache
const clearBannerCache = async () => {
  const redis = getRedisClient();
  if (redis) {
    try {
      await redis.del('cache:/api/banner');
      await redis.del('cache:/api/banner/');
    } catch (err) {}
  }
};

//
// 🔥 UPLOAD HELPER (same as parking)
//
const uploadToCloudinary = (buffer) => {
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder: "banners",
      },
      (error, result) => {
        if (error) return reject(error);
        resolve(result);
      }
    );

    streamifier.createReadStream(buffer).pipe(stream);
  });
};

//
// ✅ CREATE BANNER (ADMIN)
//
export const createBanner = async (req, res) => {
  try {
    const { title, description, order } = req.body;

    if (!title) {
      return res.status(400).json({
        success: false,
        message: "Title is required",
      });
    }

    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: "Image is required",
      });
    }

    // 🔥 Upload to Cloudinary
    const result = await uploadToCloudinary(req.file.buffer);

    const banner = await Banner.create({
      title,
      description,
      image: result.secure_url,
      order: order || 0,
    });

    // Clear cache so the new banner appears immediately
    await clearBannerCache();

    return res.status(201).json({
      success: true,
      message: "Banner created",
      data: banner,
    });
  } catch (err) {
    console.error("Banner error:", err);
    return res.status(500).json({
      success: false,
      message: "Failed to create banner",
    });
  }
};

//
// ✅ GET ALL ACTIVE BANNERS (USER)
//
export const getBanners = async (req, res) => {
  try {
    const banners = await Banner.find({ isActive: true })
      .sort({ order: 1, createdAt: -1 });

    return res.status(200).json({
      success: true,
      data: banners,
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({
      success: false,
      message: "Failed to fetch banners",
    });
  }
};

//
// ✅ GET ALL BANNERS (ADMIN - INCLUDING INACTIVE)
//
export const getAllBanners = async (req, res) => {
  try {
    const banners = await Banner.find()
      .sort({ order: 1, createdAt: -1 });

    return res.status(200).json({
      success: true,
      data: banners,
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({
      success: false,
      message: "Failed to fetch all banners",
    });
  }
};


//
// ✅ TOGGLE ACTIVE
//
export const toggleBanner = async (req, res) => {
  try {
    const { id } = req.params;

    const banner = await Banner.findById(id);

    if (!banner) {
      return res.status(404).json({
        success: false,
        message: "Banner not found",
      });
    }

    banner.isActive = !banner.isActive;
    await banner.save();

    // Clear cache so changes appear immediately
    await clearBannerCache();

    return res.status(200).json({
      success: true,
      message: `Banner ${banner.isActive ? "activated" : "deactivated"}`,
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      message: "Error updating banner",
    });
  }
};

//
// ✅ DELETE
//
export const deleteBanner = async (req, res) => {
  try {
    const { id } = req.params;

    await Banner.findByIdAndDelete(id);

    // Clear cache so changes appear immediately
    await clearBannerCache();

    return res.status(200).json({
      success: true,
      message: "Banner deleted",
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      message: "Error deleting banner",
    });
  }
};