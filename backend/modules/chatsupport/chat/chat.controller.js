import { handleIncomingMessage, getMessages as fetchMessages, markMessagesRead } from "./chat.service.js";
import { Ticket } from "../../../models/Ticket.js";

const VALID_ROLES = ["buyer", "seller", "agent", "captain", "ai", "system"];

const resolveRole = (user) => {
  // Captain users have isCaptain:true on the User model, not necessarily role:"captain"
  if (user?.isCaptain || user?.isCaptainHired) return "captain";
  const r = user?.role;
  return VALID_ROLES.includes(r) ? r : "buyer";
};

const isAllowed = async (ticket, user) => {
  const uid = (user?._id || user?.id)?.toString();
  if (!uid) return false;

  const owner        = ticket.userId?.toString() === uid;
  const staff        = user?.role === "agent" || user?.role === "admin" || user?.isAdmin;
  const linkedSeller = ticket?.metadata?.sellerId?.toString() === uid;

  // Captains (isCaptain:true on the User model) are area support workers.
  // Area-level filtering is already enforced by getCaptainQueue when fetching
  // tickets, so any authenticated captain may read/write tickets they can see.
  const isCaptainUser = user?.isCaptain || user?.isCaptainHired;

  return owner || staff || linkedSeller || isCaptainUser;
};

// GET /chat/:ticketId/messages
export const getMessages = async (req, res) => {
  const { ticketId } = req.params;
  const { page = 1, limit = 50 } = req.query;

  const ticket = await Ticket.findById(ticketId).lean();
  if (!ticket) return res.status(404).json({ error: "Ticket not found" });
  if (!await isAllowed(ticket, req.user)) return res.status(403).json({ error: "Forbidden" });

  const result = await fetchMessages(ticketId, { page: +page, limit: +limit });
  res.json({ success: true, ...result });
};

// POST /chat/:ticketId/messages
export const sendMessage = async (req, res) => {
  const { ticketId } = req.params;
  const { message } = req.body;
  if (!message) return res.status(400).json({ error: "message is required" });

  const ticket = await Ticket.findById(ticketId).lean();
  if (!ticket) return res.status(404).json({ error: "Ticket not found" });
  if (!await isAllowed(ticket, req.user)) return res.status(403).json({ error: "Forbidden" });

  const { userMsg, aiMsg } = await handleIncomingMessage({
    ticketId,
    senderId: (req.user?._id || req.user?.id)?.toString(),
    senderRole: resolveRole(req.user),
    senderName: req.user?.name || req.user?.email || "User",
    message,
  });

  // Broadcast to socket room so buyer+seller+captain all receive in real-time
  // even when the sender used this REST endpoint instead of the socket path.
  const io = req.app.get("io");
  if (io) {
    const sanitizeMsg = (m) => {
      if (!m) return null;
      const p = m.toObject ? m.toObject() : { ...m };
      return {
        ...p,
        _id: p._id ? p._id.toString() : String(Date.now()),
        ticketId: p.ticketId ? p.ticketId.toString() : String(ticketId),
        senderId: p.senderId ? p.senderId.toString() : null,
      };
    };

    const emitToAllRooms = (msgObj) => {
      const cleanMsg = sanitizeMsg(msgObj);
      if (!cleanMsg) return;
      io.to(`ticket_${ticketId}`).emit("new_message", { message: cleanMsg });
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
  await markMessagesRead(req.params.ticketId, (req.user?._id || req.user?.id)?.toString());
  res.json({ success: true });
};

// PATCH /chat/:ticketId/toggle-ai
export const toggleAi = async (req, res) => {
  const { ticketId } = req.params;
  const { disable } = req.body || {};

  const ticket = await Ticket.findById(ticketId);
  if (!ticket) return res.status(404).json({ error: "Ticket not found" });

  ticket.aiDisabled = disable !== undefined ? Boolean(disable) : !ticket.aiDisabled;
  await ticket.save();

  res.json({ success: true, aiDisabled: ticket.aiDisabled });
};
