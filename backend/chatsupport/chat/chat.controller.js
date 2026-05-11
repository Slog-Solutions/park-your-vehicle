import { handleIncomingMessage, getMessages as fetchMessages, markMessagesRead } from "./chat.service.js";
import { Ticket } from "../../models/Ticket.js";

const VALID_ROLES = ["buyer", "seller", "agent", "ai", "system"];

const resolveRole = (user) => {
  const r = user?.role;
  return VALID_ROLES.includes(r) ? r : "buyer";
};

const isAllowed = (ticket, user) => {
  const owner = ticket.userId?.toString() === (user?._id || user?.id)?.toString();
  const staff = user?.role === "agent" || user?.role === "admin" || user?.isAdmin;
  return owner || staff;
};

// GET /chat/:ticketId/messages
export const getMessages = async (req, res) => {
  const { ticketId } = req.params;
  const { page = 1, limit = 50 } = req.query;

  const ticket = await Ticket.findById(ticketId).lean();
  if (!ticket) return res.status(404).json({ error: "Ticket not found" });
  if (!isAllowed(ticket, req.user)) return res.status(403).json({ error: "Forbidden" });

  const result = await fetchMessages(ticketId, { page: +page, limit: +limit });
  res.json({ success: true, ...result });
};

// POST /chat/:ticketId/messages — saves user msg, triggers AI reply, returns both
export const sendMessage = async (req, res) => {
  const { ticketId } = req.params;
  const { message } = req.body;
  if (!message) return res.status(400).json({ error: "message is required" });

  const ticket = await Ticket.findById(ticketId).lean();
  if (!ticket) return res.status(404).json({ error: "Ticket not found" });
  if (!isAllowed(ticket, req.user)) return res.status(403).json({ error: "Forbidden" });

  const { userMsg, aiMsg } = await handleIncomingMessage({
    ticketId,
    senderId: (req.user?._id || req.user?.id)?.toString(),
    senderRole: resolveRole(req.user),
    senderName: req.user?.name || req.user?.email || "User",
    message,
  });

  // Return both messages so the client can display them immediately
  res.status(201).json({
    success: true,
    message: userMsg,
    aiMessage: aiMsg || null,
  });
};

// PATCH /chat/:ticketId/read
export const markRead = async (req, res) => {
  await markMessagesRead(req.params.ticketId, (req.user?._id || req.user?.id)?.toString());
  res.json({ success: true });
};
