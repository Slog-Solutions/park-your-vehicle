import express from "express";
import { protect,adminOnly } from '../middleware/auth.js';
import { upsertStatePricing } from "../controllers/stateProicing.controller.js";

const router = express.Router();

// Only super admin can configure
router.post("/state-pricing", protect, adminOnly, upsertStatePricing);

export default router;