import { createTicket as create, getUserTickets as fetchUserTickets, getTicketById, updateTicketStatus, assignAgent as assign, getOpenTickets } from "./ticket.service.js";
import User from "../../models/User.js";
import { SupportSession } from "../../models/SupportSession.js";
import { Message } from "../../models/Message.js";

export const createTicket = async (req, res) => {
  const { subject, category, priority, metadata, supportSessionId } = req.body;
  const u = req.user || {};

  if (!subject) return res.status(400).json({ error: "subject is required" });

  const ticket = await create({
    userId: u._id || u.id,
    userRole: u.role && ["buyer", "seller"].includes(u.role) ? u.role : "buyer",
    userName: u.name || u.email || "User",
    userPhone: u.phone || undefined,
    subject,
    category,
    priority,
    metadata,
  });

  if (supportSessionId) {
    const session = await SupportSession.findById(supportSessionId);
    if (session && (!session.userId || session.userId.toString() === (u._id || u.id)?.toString())) {
      session.status = "ticket_created";
      session.linkedTicketId = ticket._id;
      session.lastMessageAt = new Date();
      await session.save();

      await Message.updateMany(
        { sessionId: session._id, ticketId: null },
        { $set: { ticketId: ticket._id } }
      );
    }
  }

  res.status(201).json({ success: true, ticket });
};

export const getUserTickets = async (req, res) => {
  const { status, page = 1, limit = 20 } = req.query;
  const tickets = await fetchUserTickets(req.user?.id, { status, page: +page, limit: +limit });
  res.json({ success: true, ...tickets });
};

export const getTicket = async (req, res) => {
  const ticket = await getTicketById(req.params.ticketId, req.user);
  if (!ticket) return res.status(404).json({ error: "Ticket not found" });
  res.json({ success: true, ticket });
};

export const updateStatus = async (req, res) => {
  const { status } = req.body;
  const ticket = await updateTicketStatus(req.params.ticketId, status, req.user);
  res.json({ success: true, ticket });
};

export const assignAgent = async (req, res) => {
  if (req.user?.role !== "agent" && req.user?.role !== "admin") {
    return res.status(403).json({ error: "Only agents can assign tickets" });
  }
  const { agentId, agentName } = req.body;
  const resolvedAgentId = agentId || req.user?.id;
  let resolvedAgentPhone = req.user?.phone || null;

  if (resolvedAgentId && resolvedAgentId.toString() !== (req.user?.id || req.user?._id)?.toString()) {
    const agentUser = await User.findById(resolvedAgentId).select("phone").lean();
    resolvedAgentPhone = agentUser?.phone || null;
  }

  const ticket = await assign(req.params.ticketId, {
    agentId: resolvedAgentId,
    agentName: agentName || req.user?.name,
    agentPhone: resolvedAgentPhone,
  });
  res.json({ success: true, ticket });
};

export const getAgentQueue = async (req, res) => {
  if (req.user?.role !== "agent" && req.user?.role !== "admin") {
    return res.status(403).json({ error: "Agents only" });
  }
  const { page = 1, limit = 20 } = req.query;
  const tickets = await getOpenTickets({ page: +page, limit: +limit });
  res.json({ success: true, ...tickets });
};
