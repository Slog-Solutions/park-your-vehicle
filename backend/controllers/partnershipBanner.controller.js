import { PartnershipBanner } from "../models/partnershipBanner.model.js";
import cloudinary from "../config/cloudinary.js";
import streamifier from "streamifier";
import { getRedisClient } from "../config/redis.js";
import { logger } from '../utils/logger.js';

// Helper to clear partnership banner cache
const clearPartnershipBannerCache = async () => {
  const redis = getRedisClient();
  if (redis && redis.status === 'ready') {
    try {
      await Promise.race([
        Promise.all([redis.del('cache:/api/partnership-banner'), redis.del('cache:/api/partnership-banner/')]),
        new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 500)),
      ]);
    } catch (err) {}
  }
};

// Cloudinary upload helper
const uploadToCloudinary = (buffer) => {
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder: "partnership_banners",
      },
      (error, result) => {
        if (error) return reject(error);
        resolve(result);
      }
    );

    streamifier.createReadStream(buffer).pipe(stream);
  });
};

// Create partnership banner
export const createPartnershipBanner = async (req, res) => {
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

    // Upload to Cloudinary
    const result = await uploadToCloudinary(req.file.buffer);

    const banner = await PartnershipBanner.create({
      title,
      description,
      image: result.secure_url,
      order: order || 0,
    });

    await clearPartnershipBannerCache();

    return res.status(201).json({
      success: true,
      message: "Partnership banner created",
      data: banner,
    });
  } catch (err) {
    logger.error("Partnership banner error:", err);
    return res.status(500).json({
      success: false,
      message: "Failed to create partnership banner",
    });
  }
};

// Get active partnership banners (User)
export const getPartnershipBanners = async (req, res) => {
  try {
    const banners = await PartnershipBanner.find({ isActive: true })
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
      message: "Failed to fetch partnership banners",
    });
  }
};

// Get all partnership banners (Admin)
export const getAdminPartnershipBanners = async (req, res) => {
  try {
    const banners = await PartnershipBanner.find()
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
      message: "Failed to fetch admin partnership banners",
    });
  }
};

// Toggle partnership banner active status
export const togglePartnershipBanner = async (req, res) => {
  try {
    const { id } = req.params;

    const banner = await PartnershipBanner.findById(id);

    if (!banner) {
      return res.status(404).json({
        success: false,
        message: "Partnership banner not found",
      });
    }

    banner.isActive = !banner.isActive;
    await banner.save();

    await clearPartnershipBannerCache();

    return res.status(200).json({
      success: true,
      message: `Partnership banner ${banner.isActive ? "activated" : "deactivated"}`,
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      message: "Error updating partnership banner",
    });
  }
};

// Delete partnership banner
export const deletePartnershipBanner = async (req, res) => {
  try {
    const { id } = req.params;

    await PartnershipBanner.findByIdAndDelete(id);

    await clearPartnershipBannerCache();

    return res.status(200).json({
      success: true,
      message: "Partnership banner deleted",
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      message: "Error deleting partnership banner",
    });
  }
};

// Update partnership banner order
export const updatePartnershipBannerOrder = async (req, res) => {
  try {
    const { id } = req.params;
    const { order } = req.body;

    const banner = await PartnershipBanner.findById(id);
    if (!banner) {
      return res.status(404).json({
        success: false,
        message: "Partnership banner not found",
      });
    }

    banner.order = Number(order) || 0;
    await banner.save();

    await clearPartnershipBannerCache();

    return res.status(200).json({
      success: true,
      message: "Partnership banner order updated",
      data: banner,
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      message: "Error updating partnership banner order",
    });
  }
};

//
// ✅ UPDATE PARTNERSHIP BANNER (Edit)
//
export const updatePartnershipBanner = async (req, res) => {
  try {
    const { id } = req.params;
    const { title, description, order } = req.body;

    const banner = await PartnershipBanner.findById(id);
    if (!banner) {
      return res.status(404).json({
        success: false,
        message: "Partnership banner not found",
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
    await clearPartnershipBannerCache();

    return res.status(200).json({
      success: true,
      message: "Partnership banner updated successfully",
      data: banner,
    });
  } catch (err) {
    logger.error("Update Partnership Banner error:", err);
    return res.status(500).json({
      success: false,
      message: "Failed to update partnership banner",
    });
  }
};
