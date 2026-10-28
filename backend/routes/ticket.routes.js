import { Router } from "express";
import { asyncHandler } from "../middlewares/error.middleware.js";
import { protect } from "../middlewares/auth.js";
import {
  createTicket,
  getUserTickets,
  getTicket,
  updateStatus,
  claimTicket,
  assignAgent,
  getAgentQueue,
  getSellerQueue,
  getCaptainQueue,
  getCustomerTickets,
  getCustomerCareTickets,
  downloadTicketReport,
  releaseTicket,
  rateTicket,
  getAgentRatingStats,
  getAgentStats,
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

// Customer Care role ticket queue & statistics
router.get("/customercare/tickets", protect, asyncHandler(getCustomerCareTickets));
router.get("/customer/tickets", protect, asyncHandler(getCustomerTickets));

// Agent rating statistics & profile statistics
router.get("/agent/:agentId/rating-stats", asyncHandler(getAgentRatingStats));
router.get("/agent/:agentId/stats", asyncHandler(getAgentStats));

// Rate an agent on a ticket
router.post("/:ticketId/rate", protect, asyncHandler(rateTicket));

// Ticket report PDF download (enforces strict authorization matching ticket view)
router.get("/:ticketId/report", protect, asyncHandler(downloadTicketReport));
router.get("/:ticketId/pdf", protect, asyncHandler(downloadTicketReport));

// Claim ticket (Customer Care / support staff action)
router.post("/:ticketId/claim", protect, asyncHandler(claimTicket));
router.patch("/:ticketId/claim", protect, asyncHandler(claimTicket));

// Release ticket (assigned Customer Care agent or admin returns ticket to unassigned pool)
router.post("/:ticketId/release", protect, asyncHandler(releaseTicket));
router.patch("/:ticketId/release", protect, asyncHandler(releaseTicket));

// Details, status update, admin assignment
router.get("/:ticketId", protect, asyncHandler(getTicket));
router.patch("/:ticketId/status", protect, asyncHandler(updateStatus));
router.patch("/:ticketId/assign", protect, asyncHandler(assignAgent));

export default router;
