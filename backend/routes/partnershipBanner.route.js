import express from "express";
import {
  createPartnershipBanner,
  getPartnershipBanners,
  getAdminPartnershipBanners,
  togglePartnershipBanner,
  deletePartnershipBanner,
  updatePartnershipBannerOrder,
} from "../controllers/partnershipBanner.controller.js";
import { protect, adminOnly } from "../middleware/auth.js";
import { upload } from '../middleware/upload.js'
import { cacheMiddleware } from '../middleware/cache.js';
import { validate } from '../middleware/validation.js';
import { createBannerSchema, updateBannerOrderSchema, bannerParamsSchema } from '../schemas/banner/index.js';

const router = express.Router();

// USER
router.get("/", cacheMiddleware(3600), getPartnershipBanners);

// ADMIN
router.get("/admin", protect, adminOnly, getAdminPartnershipBanners);
router.post("/create-banner", protect, adminOnly, upload.single("image"), validate({ body: createBannerSchema }), createPartnershipBanner);
router.patch("/:id/toggle", protect, adminOnly, validate({ params: bannerParamsSchema }), togglePartnershipBanner);
router.patch("/:id/order", protect, adminOnly, validate(updateBannerOrderSchema), updatePartnershipBannerOrder);
router.delete("/:id", protect, adminOnly, validate({ params: bannerParamsSchema }), deletePartnershipBanner);

export default router;
