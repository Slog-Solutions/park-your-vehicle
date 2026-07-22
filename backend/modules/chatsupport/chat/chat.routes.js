import { Router } from "express";
import { asyncHandler } from "../../../middleware/error.middleware.js";
import { getMessages, sendMessage, markRead } from "./chat.controller.js";

const router = Router();

router.get("/:ticketId/messages", asyncHandler(getMessages));
router.post("/:ticketId/messages", asyncHandler(sendMessage));
router.patch("/:ticketId/read", asyncHandler(markRead));

export default router;
