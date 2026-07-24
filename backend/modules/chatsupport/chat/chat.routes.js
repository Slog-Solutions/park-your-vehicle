import { Router } from "express";
import { asyncHandler } from "../../../middleware/error.middleware.js";
import { getMessages, sendMessage, markRead, toggleAi } from "./chat.controller.js";

const router = Router();

router.get("/:ticketId/messages", asyncHandler(getMessages));
router.post("/:ticketId/messages", asyncHandler(sendMessage));
router.patch("/:ticketId/read", asyncHandler(markRead));
router.patch("/:ticketId/toggle-ai", asyncHandler(toggleAi));

export default router;
