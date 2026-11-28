import mongoose from "mongoose";
import { handleIncomingMessage, getMessages as fetchMessages, markMessagesRead } from "../services/chat.service.js";
import { Ticket } from "../models/Ticket.js";

const VALID_ROLES = ["buyer", "seller", "agent", "captain", "ai", "system"];

const resolveRole = (user) => {
  if (
    user?.isSuperAdmin ||
    user?.isAdmin ||
    user?.role === "admin" ||
    user?.role === "customer_care" ||
    user?.role === "customercare" ||
    user?.role === "customer" ||
    user?.role === "agent"
  ) {
    return "agent";
  }
  if (user?.isCaptain || user?.isCaptainHired) return "captain";
  const r = user?.role;
  return VALID_ROLES.includes(r) ? r : "buyer";
};

const findTicket = async (ticketId) => {
  const isObjectId = mongoose.Types.ObjectId.isValid(ticketId);
  const filter = isObjectId ? { _id: ticketId } : { ticketNumber: ticketId };
  return Ticket.findOne(filter).lean();
};

const isAllowed = async (ticket, user) => {
  const uid = (user?._id || user?.id)?.toString();
  if (!uid) return false;

  const isAdmin = !!(user?.isAdmin || user?.isSuperAdmin || user?.role === "admin" || user?.role === "superadmin");
  if (isAdmin) return true;

  const owner = ticket.userId?.toString() === uid;
  if (owner) return true;

  const linkedSeller = ticket?.metadata?.sellerId?.toString() === uid;
  if (linkedSeller) return true;

  const isCaptainUser = user?.isCaptain || user?.isCaptainHired || ticket?.metadata?.captainId === uid || ticket?.metadata?.captainHiredId === uid;
  if (isCaptainUser) return true;

  const isCustomerCare =
    user?.role === "customer_care" ||
    user?.role === "customercare" ||
    user?.role === "customer" ||
    user?.role === "agent";

  if (isCustomerCare) {
    const isUnassigned = !ticket.assignedAgent?.agentId && ["open", "pending"].includes(ticket.status);
    const isMyAssigned = ticket.assignedAgent?.agentId?.toString() === uid;
    const isMyResolved = ticket.resolvedBy?.userId?.toString() === uid;

    return isUnassigned || isMyAssigned || isMyResolved;
  }

  return false;
};

// GET /chat/:ticketId/messages
export const getMessages = async (req, res) => {
  const { ticketId } = req.params;
  const { page = 1, limit = 50 } = req.query;

  const ticket = await findTicket(ticketId);
  if (!ticket) return res.status(404).json({ error: "Ticket not found" });
  if (!(await isAllowed(ticket, req.user))) return res.status(403).json({ error: "Forbidden" });

  const result = await fetchMessages(ticket._id, { page: +page, limit: +limit });
  res.json({ success: true, ...result });
};

// POST /chat/:ticketId/messages
export const sendMessage = async (req, res) => {
  const { ticketId } = req.params;
  const { message } = req.body;
  if (!message) return res.status(400).json({ error: "message is required" });

  const ticket = await findTicket(ticketId);
  if (!ticket) return res.status(404).json({ error: "Ticket not found" });
  if (!(await isAllowed(ticket, req.user))) return res.status(403).json({ error: "Forbidden" });

  const uid = (req.user?._id || req.user?.id)?.toString();
  const isAdmin = !!(req.user?.isAdmin || req.user?.isSuperAdmin || req.user?.role === "admin");
  const senderRole = resolveRole(req.user);

  // If customer care agent, require ticket to be assigned to them to reply
  if (senderRole === "agent" && !isAdmin) {
    const isAssignedToMe = ticket.assignedAgent?.agentId?.toString() === uid;
    if (!isAssignedToMe) {
      return res.status(403).json({
        error: "You must pick/claim this ticket before sending messages to the user.",
      });
    }
    if (ticket.status === "closed") {
      return res.status(400).json({ error: "Cannot send messages on a closed ticket" });
    }
  }

  // Track first response time if this is the first agent response
  if (senderRole === "agent" && !ticket.firstResponseAt) {
    await Ticket.updateOne({ _id: ticket._id }, { $set: { firstResponseAt: new Date() } });
  }

  const { userMsg, aiMsg } = await handleIncomingMessage({
    ticketId: ticket._id,
    senderId: uid,
    senderRole,
    senderName: req.user?.name || req.user?.email || "Support Agent",
    message,
  });

  // Broadcast to socket room so buyer+seller+captain all receive in real-time
  const io = req.app.get("io");
  if (io) {
    const sanitizeMsg = (m) => {
      if (!m) return null;
      const p = m.toObject ? m.toObject() : { ...m };
      return {
        ...p,
        _id: p._id ? p._id.toString() : String(Date.now()),
        ticketId: p.ticketId ? p.ticketId.toString() : String(ticket._id),
        senderId: p.senderId ? p.senderId.toString() : null,
      };
    };

    const emitToAllRooms = (msgObj) => {
      const cleanMsg = sanitizeMsg(msgObj);
      if (!cleanMsg) return;
      io.to(`ticket_${ticket._id}`).emit("new_message", { message: cleanMsg });
      io.to("support-admin").emit("new_message", { message: cleanMsg });
      if (ticket.userId) {
        io.to(`user-${ticket.userId}`).emit("new_message", { message: cleanMsg });
      }
      if (ticket.metadata?.sellerId) {
        io.to(`seller-${ticket.metadata.sellerId}`).emit("new_message", { message: cleanMsg });
      }
      if (ticket.metadata?.captainId) {
        io.to(`captain-${ticket.metadata.captainId}`).emit("new_message", { message: cleanMsg });
      }
      if (ticket.metadata?.captainHiredId && ticket.metadata.captainHiredId !== ticket.metadata.captainId) {
        io.to(`captain-${ticket.metadata.captainHiredId}`).emit("new_message", { message: cleanMsg });
      }
    };

    emitToAllRooms(userMsg);
    if (aiMsg) {
      setTimeout(() => {
        emitToAllRooms(aiMsg);
      }, 800);
    }
  }

  res.status(201).json({ success: true, message: userMsg, aiMessage: aiMsg || null });
};

// PATCH /chat/:ticketId/read
export const markRead = async (req, res) => {
  const ticket = await findTicket(req.params.ticketId);
  const actualId = ticket ? ticket._id : req.params.ticketId;
  await markMessagesRead(actualId, (req.user?._id || req.user?.id)?.toString());
  res.json({ success: true });
};
