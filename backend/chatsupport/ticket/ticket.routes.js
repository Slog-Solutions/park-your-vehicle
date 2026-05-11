import { Router } from "express";
import { asyncHandler } from "../../middleware/error.middleware.js";
import { createTicket, getUserTickets, getTicket, updateStatus, assignAgent, getAgentQueue } from "./ticket.controller.js";

const router = Router();

router.post("/", asyncHandler(createTicket));
router.get("/", asyncHandler(getUserTickets));
router.get("/agent/queue", asyncHandler(getAgentQueue));
router.get("/:ticketId", asyncHandler(getTicket));
router.patch("/:ticketId/status", asyncHandler(updateStatus));
router.patch("/:ticketId/assign", asyncHandler(assignAgent));

export default router;
