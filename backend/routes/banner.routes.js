import express from "express";
import {
  createBanner,
  getBanners,
  getAdminBanners,
  getAllBanners,
  toggleBanner,
  deleteBanner,
  updateBannerOrder,
  updateBanner,
} from "../controllers/banner.controller.js";
import { protect, adminOnly } from "../middlewares/auth.js";
import { upload, validateUploadMagicBytes } from '../middlewares/upload.js';
import { cacheMiddleware } from '../middlewares/cache.js';

const router = express.Router();

// USER
router.get("/", cacheMiddleware(3600), getBanners);

// ADMIN
router.get("/admin", protect, adminOnly, getAdminBanners);
router.get("/all", protect, adminOnly, getAllBanners);
router.post("/create-banner", protect, adminOnly, upload.single("image"), validateUploadMagicBytes, createBanner);
router.patch("/:id/toggle", protect, adminOnly, toggleBanner);
router.patch("/:id/order", protect, adminOnly, updateBannerOrder);
router.put("/:id", protect, adminOnly, upload.single("image"), validateUploadMagicBytes, updateBanner);
router.delete("/:id", protect, adminOnly, deleteBanner);

export default router;
