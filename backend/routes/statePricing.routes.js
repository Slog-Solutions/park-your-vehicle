import express from "express";
import { protect, adminOnly } from '../middleware/auth.js';
import { validate } from '../middleware/validation.js';
import {
  upsertStatePricingSchema,
  statePricingParamsSchema,
  deleteStatePricingParamsSchema
} from '../schemas/statePricing/index.js';
import { deleteStatePricing, getAllStatePricing, getStatePricingByState, upsertStatePricing } from "../controllers/stateProicing.controller.js";
import { cacheMiddleware } from '../middleware/cache.js';

const router = express.Router();

// Only super admin can configure
router.post("/state-pricing", protect, adminOnly, validate({ body: upsertStatePricingSchema }), upsertStatePricing);
router.get("/", cacheMiddleware(86400), getAllStatePricing);
router.get("/:state", cacheMiddleware(86400), validate({ params: statePricingParamsSchema }), getStatePricingByState);
router.delete("/:id", protect, adminOnly, validate({ params: deleteStatePricingParamsSchema }), deleteStatePricing);

export default router;