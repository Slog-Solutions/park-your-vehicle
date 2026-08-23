import express from "express";
import { protect,adminOnly } from '../middlewares/auth.js';
import { deleteStatePricing, getAllStatePricing, getStatePricingByState, upsertStatePricing } from "../controllers/statePricing.controller.js";
import { cacheMiddleware } from '../middlewares/cache.js';

const router = express.Router();

// Only super admin can configure
router.post("/state-pricing", protect, adminOnly, upsertStatePricing);
router.get("/", cacheMiddleware(86400), getAllStatePricing);
router.get("/:state", cacheMiddleware(86400), getStatePricingByState);
router.delete("/:id", deleteStatePricing);

export default router;