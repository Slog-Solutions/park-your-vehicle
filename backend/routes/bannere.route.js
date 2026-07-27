import express from "express";
import multer from "multer";
import {
  createBanner,
  getBanners,
  getAdminBanners,
  getAllBanners,
  toggleBanner,
  deleteBanner,
  updateBannerOrder,
} from "../controllers/banner.controller.js";
import { protect, adminOnly } from "../middleware/auth.js";
import { upload } from '../middleware/upload.js';
import { cacheMiddleware } from '../middleware/cache.js';
import { validate } from '../middleware/validation.js';
import { createBannerSchema, updateBannerOrderSchema, bannerParamsSchema } from '../schemas/banner/index.js';

const router = express.Router();

// USER
router.get("/", cacheMiddleware(3600), getBanners);

// ADMIN
router.get("/admin", protect, adminOnly, getAdminBanners);
router.get("/all", protect, adminOnly, getAllBanners);
router.post("/create-banner", protect, adminOnly, upload.single("image"), validate({ body: createBannerSchema }), createBanner);
router.patch("/:id/toggle", protect, adminOnly, validate({ params: bannerParamsSchema }), toggleBanner);
router.patch("/:id/order", protect, adminOnly, validate(updateBannerOrderSchema), updateBannerOrder);
router.delete("/:id", protect, adminOnly, validate({ params: bannerParamsSchema }), deleteBanner);

export default router;
