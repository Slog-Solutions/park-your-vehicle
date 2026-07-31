import { Router } from "express";
import { asyncHandler } from "../middlewares/error.middleware.js";
import { initiateCall, getCallSession, getTicketCalls } from "../controllers/voice.controller.js";

const router = Router();

router.post("/initiate", asyncHandler(initiateCall));
router.get("/session/:callSessionId", asyncHandler(getCallSession));
router.get("/ticket/:ticketId", asyncHandler(getTicketCalls));

export default router;
