import express from "express";
import { protect } from "../middlewares/auth.js";
import { getSupportContext } from "../controllers/supportContext.controller.js";



const router = express.Router();

router.get("/:type", protect, getSupportContext);

export default router;