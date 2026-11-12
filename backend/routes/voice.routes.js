import { Router } from "express";
import { asyncHandler } from "../middlewares/error.middleware.js";
import { initiateCall, getCallSession, getTicketCalls } from "../controllers/voice.controller.js";
import {
  getIceServersConfig,
  requestCall,
  agentCallUser,
  handleCallAction,
  getActiveTicketCall,
  getAgentPendingCallRequests,
} from "../controllers/webrtcVoice.controller.js";

const router = Router();

// Legacy phone calling endpoints (preserved)
router.post("/initiate", asyncHandler(initiateCall));
router.get("/session/:callSessionId", asyncHandler(getCallSession));
router.get("/ticket/:ticketId", asyncHandler(getTicketCalls));

// WebRTC Browser-to-Browser Voice Calling Endpoints
router.get("/ice-servers", asyncHandler(getIceServersConfig));
router.post("/webrtc/request", asyncHandler(requestCall));
router.post("/webrtc/agent-call", asyncHandler(agentCallUser));
router.post("/webrtc/action", asyncHandler(handleCallAction));
router.get("/webrtc/active/:ticketId", asyncHandler(getActiveTicketCall));
router.get("/webrtc/pending-requests", asyncHandler(getAgentPendingCallRequests));

export default router;
