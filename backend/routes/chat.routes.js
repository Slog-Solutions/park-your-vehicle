import { Router } from "express";
import { asyncHandler } from "../middlewares/error.middleware.js";
import { getMessages, sendMessage, markRead } from "../controllers/chat.controller.js";

const router = Router();

router.get("/:ticketId/messages", asyncHandler(getMessages));
router.post("/:ticketId/messages", asyncHandler(sendMessage));
router.patch("/:ticketId/read", asyncHandler(markRead));

export default router;
