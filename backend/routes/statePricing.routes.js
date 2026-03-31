import express from "express";
import { protect,adminOnly } from '../middleware/auth.js';
import { deleteStatePricing, getAllStatePricing, getStatePricingByState, upsertStatePricing } from "../controllers/stateProicing.controller.js";

const router = express.Router();

// Only super admin can configure
router.post("/state-pricing", protect, adminOnly, upsertStatePricing);
router.get("/", getAllStatePricing);
router.get("/:state", getStatePricingByState);
router.delete("/:id", deleteStatePricing);

export default router;