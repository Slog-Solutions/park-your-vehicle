import express from "express";
import {
  createPartnershipBanner,
  getPartnershipBanners,
  getAdminPartnershipBanners,
  togglePartnershipBanner,
  deletePartnershipBanner,
  updatePartnershipBannerOrder,
  updatePartnershipBanner,
} from "../controllers/partnershipBanner.controller.js";
import { protect, adminOnly } from "../middlewares/auth.js";
import { upload } from '../middlewares/upload.js'
import { cacheMiddleware } from '../middlewares/cache.js';

const router = express.Router();

// USER
router.get("/", cacheMiddleware(3600), getPartnershipBanners);

// ADMIN
router.get("/admin", protect, adminOnly, getAdminPartnershipBanners);
router.post("/create-banner", protect, adminOnly, upload.single("image"), createPartnershipBanner);
router.patch("/:id/toggle", protect, adminOnly, togglePartnershipBanner);
router.patch("/:id/order", protect, adminOnly, updatePartnershipBannerOrder);
router.put("/:id", protect, adminOnly, upload.single("image"), updatePartnershipBanner);
router.delete("/:id", protect, adminOnly, deletePartnershipBanner);

export default router;
