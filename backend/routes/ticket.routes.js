import { Router } from "express";
import { asyncHandler } from "../middlewares/error.middleware.js";
import {
  createTicket,
  getUserTickets,
  getTicket,
  updateStatus,
  assignAgent,
  getAgentQueue,
  getSellerQueue,
  getCaptainQueue,
} from "../controllers/ticket.controller.js";

const router = Router();

router.post("/", asyncHandler(createTicket));
router.get("/", asyncHandler(getUserTickets));

// Seller sees incoming buyer tickets for their parking spaces
router.get("/seller/my-tickets", asyncHandler(getSellerQueue));

// Captain sees tickets routed to them by pincode area
router.get("/captain/my-tickets", asyncHandler(getCaptainQueue));

// Agent queue
router.get("/agent/queue", asyncHandler(getAgentQueue));

router.get("/:ticketId", asyncHandler(getTicket));
router.patch("/:ticketId/status", asyncHandler(updateStatus));
router.patch("/:ticketId/assign", asyncHandler(assignAgent));

export default router;
