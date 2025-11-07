import express from "express";
import { protect } from "../middleware/auth.js";
import { rateBuyer, getBuyerRating, getBuyerComments } from "../controllers/sellerToBuyerRatingController.js";

const router = express.Router();

router.post("/rate-buyer", protect, rateBuyer);
router.get("/buyer-rating/:buyerId", getBuyerRating);
router.get("/buyer-comments/:buyerId", getBuyerComments);

export default router;
