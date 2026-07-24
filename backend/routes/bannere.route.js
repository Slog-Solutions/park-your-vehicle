<<<<<<< HEAD
import express from "express";
import multer from "multer";
import {
  createBanner,
  getBanners,
  getAdminBanners,
  toggleBanner,
  deleteBanner,
  updateBannerOrder,
} from "../controllers/banner.controller.js";
import { protect,  adminOnly } from "../middleware/auth.js";
import {upload}  from '../middleware/upload.js'
import { cacheMiddleware } from '../middleware/cache.js';

const router = express.Router();
// USER
router.get("/", cacheMiddleware(3600), getBanners);

// ADMIN
router.get("/admin", protect, adminOnly, getAdminBanners);
router.post("/create-banner", protect,  adminOnly, upload.single("image"), createBanner);
router.patch("/:id/toggle", protect,  adminOnly, toggleBanner);
router.patch("/:id/order", protect,  adminOnly, updateBannerOrder);
router.delete("/:id", protect,  adminOnly, deleteBanner);

export default router;
=======
import express from "express";
import multer from "multer";
import {
  createBanner,
  getBanners,
  getAllBanners,
  toggleBanner,
  deleteBanner,
} from "../controllers/banner.controller.js";
import { protect,  adminOnly } from "../middleware/auth.js";
import {upload}  from '../middleware/upload.js'
import { cacheMiddleware } from '../middleware/cache.js';

const router = express.Router();
// USER
router.get("/", cacheMiddleware(3600), getBanners);

// ADMIN
router.get("/all", protect, adminOnly, getAllBanners);
router.post("/create-banner", protect,  adminOnly, upload.single("image"), createBanner);
router.patch("/:id/toggle", protect,  adminOnly, toggleBanner);
router.delete("/:id", protect,  adminOnly, deleteBanner);

export default router;
>>>>>>> origin/devops
