import express from "express";
import { protect,adminOnly } from '../middleware/auth.js';
import { deleteStatePricing, getAllStatePricing, getStatePricingByState, upsertStatePricing } from "../controllers/stateProicing.controller.js";
import { cacheMiddleware } from '../middleware/cache.js';

const router = express.Router();

// Only super admin can configure
router.post("/state-pricing", protect, adminOnly, upsertStatePricing);
router.get("/", cacheMiddleware(86400), getAllStatePricing);
router.get("/:state", cacheMiddleware(86400), getStatePricingByState);
router.delete("/:id", deleteStatePricing);

export default router;