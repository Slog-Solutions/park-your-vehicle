import { Banner } from "../models/banner.model.js";
import cloudinary from "../config/cloudinary.js";
import streamifier from "streamifier";
import { getRedisClient } from "../config/redis.js";
import { logger } from '../utils/logger.js';

const clearBannerCache = async () => {
  const redis = getRedisClient();
  if (redis && redis.status === 'ready') {
    try {
      await Promise.race([
        Promise.all([redis.del('cache:/api/banner'), redis.del('cache:/api/banner/')]),
        new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 500)),
      ]);
    } catch (err) {}
  }
};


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
    logger.error("Banner error:", err);
    return res.status(500).json({
      success: false,
      message: "Failed to create banner",
    });
  }
};


export const getBanners = async (req, res) => {
  try {
    const banners = await Banner.find({ isActive: true })
      .sort({ order: 1, createdAt: -1 })
      .lean();

    return res.status(200).json({
      success: true,
      data: banners,
    });
  } catch (err) {
    logger.error(err);
    return res.status(500).json({
      success: false,
      message: "Failed to fetch banners",
    });
  }
};

//
// ✅ GET ALL BANNERS (ADMIN)
//
export const getAdminBanners = async (req, res) => {
  try {
    const banners = await Banner.find()
      .sort({ order: 1, createdAt: -1 })
      .lean();

    return res.status(200).json({
      success: true,
      data: banners,
    });
  } catch (err) {
    logger.error(err);
    return res.status(500).json({
      success: false,
      message: "Failed to fetch admin banners",
    });
  }
};

export const getAllBanners = getAdminBanners;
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

//
// ✅ UPDATE ORDER
//
export const updateBannerOrder = async (req, res) => {
  try {
    const { id } = req.params;
    const { order } = req.body;

    const banner = await Banner.findById(id);
    if (!banner) {
      return res.status(404).json({
        success: false,
        message: "Banner not found",
      });
    }

    banner.order = Number(order) || 0;
    await banner.save();

    await clearBannerCache();

    return res.status(200).json({
      success: true,
      message: "Banner order updated",
      data: banner,
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      message: "Error updating banner order",
    });
  }
};
//
// ✅ UPDATE BANNER (Edit)
//
export const updateBanner = async (req, res) => {
  try {
    const { id } = req.params;
    const { title, description, order } = req.body;

    const banner = await Banner.findById(id);
    if (!banner) {
      return res.status(404).json({
        success: false,
        message: "Banner not found",
      });
    }

    if (title) banner.title = title;
    if (description !== undefined) banner.description = description;
    if (order !== undefined) banner.order = Number(order);

    if (req.file) {
      // Upload new image to Cloudinary
      const result = await uploadToCloudinary(req.file.buffer);
      banner.image = result.secure_url;
    }

    await banner.save();
    await clearBannerCache();

    return res.status(200).json({
      success: true,
      message: "Banner updated successfully",
      data: banner,
    });
  } catch (err) {
    logger.error("Update Banner error:", err);
    return res.status(500).json({
      success: false,
      message: "Failed to update banner",
    });
  }
};
