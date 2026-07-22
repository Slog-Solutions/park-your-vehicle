import { initiateCall as startCall, getCallSession as fetchSession, getCallsByTicket as fetchTicketCalls } from "./voice.service.js";
import {Ticket} from "../../../models/Ticket.js";
import User from "../../../models/User.js";

const readEnv = (key) => {
  const value = process.env[key];
  return typeof value === "string" ? value.trim() : "";
};

export const initiateCall = async (req, res) => {
  const { ticketId } = req.body;
  if (!ticketId) return res.status(400).json({ error: "ticketId is required" });

  const ticket = await Ticket.findById(ticketId).lean();
  if (!ticket) return res.status(404).json({ error: "Ticket not found" });
  const isOwner = ticket.userId?.toString() === (req.user?._id || req.user?.id)?.toString();
  if (!isOwner && req.user?.role !== "agent" && !req.user?.isAdmin) {
    return res.status(403).json({ error: "Forbidden" });
  }
  if (!req.user?.phone) return res.status(400).json({ error: "User phone number required for call" });

  let agentPhone = ticket.assignedAgent?.agentPhone || null;
  if (!agentPhone && ticket.assignedAgent?.agentId) {
    const assignedAgent = await User.findById(ticket.assignedAgent.agentId).select("phone").lean();
    agentPhone = assignedAgent?.phone || null;
  }
  agentPhone = agentPhone || readEnv("SUPPORT_AGENT_PHONE");

  if (!agentPhone) {
    return res.status(400).json({ error: "No assigned agent phone number is available for this ticket" });
  }

  const session = await startCall({
    ticketId,
    userId: req.user?.id,
    userPhone: req.user?.phone,
    agentId: ticket.assignedAgent?.agentId,
    agentPhone,
  });

  res.status(201).json({ success: true, session });
};

export const getCallSession = async (req, res) => {
  const session = await fetchSession(req.params.callSessionId);
  if (!session) return res.status(404).json({ error: "Call session not found" });
  res.json({ success: true, session });
};

export const getTicketCalls = async (req, res) => {
  const sessions = await fetchTicketCalls(req.params.ticketId);
  res.json({ success: true, sessions });
};
