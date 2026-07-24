import express from "express";
import { protect } from "../../middleware/auth.js";
import { getSupportContext } from "./supportContext.controller.js";



const router = express.Router();

router.get("/:type", protect, getSupportContext);

export default router;