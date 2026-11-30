import { CallSession } from "../models/CallSession.js";
import { Ticket } from "../models/Ticket.js";
import User from "../models/User.js";
import { getIceServers } from "../config/webrtc.js";
import { saveMessage } from "../services/chat.service.js";

/**
 * Returns ICE servers (STUN/TURN) securely configured on backend
 */
export const getIceServersConfig = async (req, res) => {
  try {
    const iceServers = getIceServers();
    return res.json({ success: true, iceServers });
  } catch (err) {
    console.error("[WebRTC] Failed to get ICE servers:", err);
    return res.status(500).json({ error: "Failed to retrieve ICE server configuration" });
  }
};

/**
 * Customer requests a call from the assigned agent
 */
export const requestCall = async (req, res) => {
  const { ticketId } = req.body;
  if (!ticketId) {
    return res.status(400).json({ error: "ticketId is required" });
  }

  const currentUserId = req.user?._id || req.user?.id;
  const ticket = await Ticket.findById(ticketId);
  if (!ticket) {
    return res.status(404).json({ error: "Ticket not found" });
  }

  if (ticket.status === "closed" || ticket.status === "resolved") {
    return res.status(400).json({ error: "Cannot request a call on a closed or resolved ticket" });
  }

  // Authorization: Only the ticket owner can request a call for their ticket
  const isOwner = ticket.userId?.toString() === currentUserId.toString();
  if (!isOwner) {
    return res.status(403).json({ error: "Unauthorized: You can only request calls for your own tickets" });
  }

  // An agent must be assigned
  if (!ticket.assignedAgent?.agentId) {
    return res.status(400).json({
      error: "No Customer Care agent has been assigned to this ticket yet. Please wait for an agent to pick your ticket.",
    });
  }

  // Prevent duplicate active requests on this ticket
  const existingActive = await CallSession.findOne({
    ticketId: ticket._id,
    status: { $in: ["requested", "ringing", "in-progress", "answered"] },
  });

  if (existingActive) {
    return res.status(409).json({
      error: "A call request or active call already exists for this ticket.",
      session: existingActive,
    });
  }

  // Prevent user from having multiple concurrent calls
  const userBusy = await CallSession.findOne({
    $or: [{ userId: currentUserId }, { agentId: currentUserId }],
    status: { $in: ["ringing", "in-progress", "answered"] },
  });

  if (userBusy) {
    return res.status(409).json({
      error: "You are already participating in an active call.",
      session: userBusy,
    });
  }

  const session = await CallSession.create({
    ticketId: ticket._id,
    userId: currentUserId,
    userPhone: req.user?.phone || null,
    agentId: ticket.assignedAgent.agentId,
    callType: "webrtc",
    initiatedBy: "user",
    status: "requested",
    startedAt: new Date(),
  });

  // Notify the assigned agent and anyone in the ticket room
  const io = req.app.get("io");
  if (io) {
    const payload = {
      callId: session._id.toString(),
      ticketId: ticket._id.toString(),
      caller: {
        id: currentUserId.toString(),
        name: req.user.name || ticket.userName || "Customer",
        role: req.user.role || "buyer",
      },
      status: "requested",
      initiatedBy: "user",
      createdAt: session.createdAt,
    };

    io.to(`ticket_${ticket._id}`).emit("call:incoming_request", payload);
    io.to(`user-${ticket.assignedAgent.agentId}`).emit("call:incoming_request", payload);
    io.to("customer-care").emit("call:incoming_request", payload);
  }

  // Save system message in chat
  try {
    const systemMsg = await saveMessage({
      ticketId: ticket._id.toString(),
      senderId: "system",
      senderRole: "system",
      senderName: "System",
      message: "📞 Customer requested a voice call with the assigned care executive.",
      type: "system",
    });
    if (io) io.to(`ticket_${ticket._id}`).emit("new_message", { message: systemMsg });
  } catch (err) {
    console.error("[WebRTC] Error saving system message:", err.message);
  }

  return res.status(201).json({ success: true, session });
};

/**
 * Agent initiates a call to the customer
 */
export const agentCallUser = async (req, res) => {
  const { ticketId } = req.body;
  if (!ticketId) {
    return res.status(400).json({ error: "ticketId is required" });
  }

  const currentUserId = req.user?._id || req.user?.id;
  const ticket = await Ticket.findById(ticketId);
  if (!ticket) {
    return res.status(404).json({ error: "Ticket not found" });
  }

  if (ticket.status === "closed" || ticket.status === "resolved") {
    return res.status(400).json({ error: "Cannot initiate a call on a closed or resolved ticket" });
  }

  // Authorization: Only the assigned agent or an admin can call the customer
  const isAssigned = ticket.assignedAgent?.agentId?.toString() === currentUserId.toString();
  const isAdmin = Boolean(req.user.isAdmin || req.user.isSuperAdmin || req.user.role === "admin");
  if (!isAssigned && !isAdmin) {
    return res.status(403).json({
      error: "Unauthorized: Only the assigned Customer Care agent or an admin can call the customer.",
    });
  }

  if (!ticket.userId) {
    return res.status(400).json({ error: "Ticket does not have an associated customer account" });
  }

  // Check if there is an existing pending call request from user for this ticket
  let session = await CallSession.findOne({
    ticketId: ticket._id,
    status: "requested",
  });

  if (session) {
    // Fulfill the user's call request by transitioning it to a ringing agent call
    session.status = "ringing";
    session.agentId = currentUserId;
    session.agentPhone = req.user?.phone || null;
    session.initiatedBy = "agent";
    session.startedAt = new Date();
    await session.save();
  } else {
    // Prevent duplicate active calls on this ticket
    const existingActive = await CallSession.findOne({
      ticketId: ticket._id,
      status: { $in: ["ringing", "in-progress", "answered"] },
    });

    if (existingActive) {
      return res.status(409).json({
        error: "An active call already exists for this ticket.",
        session: existingActive,
      });
    }

    session = await CallSession.create({
      ticketId: ticket._id,
      userId: ticket.userId,
      agentId: currentUserId,
      agentPhone: req.user?.phone || null,
      callType: "webrtc",
      initiatedBy: "agent",
      status: "ringing",
      startedAt: new Date(),
    });
  }

  const io = req.app.get("io");
  if (io) {
    const payload = {
      callId: session._id.toString(),
      ticketId: ticket._id.toString(),
      caller: {
        id: currentUserId.toString(),
        name: req.user.name || ticket.assignedAgent?.agentName || "Customer Care Agent",
        role: "agent",
      },
      status: "ringing",
      initiatedBy: "agent",
      createdAt: session.createdAt,
    };

    io.to(`ticket_${ticket._id}`).emit("call:incoming", payload);
    io.to(`user-${ticket.userId}`).emit("call:incoming", payload);
  }

  try {
    const systemMsg = await saveMessage({
      ticketId: ticket._id.toString(),
      senderId: "system",
      senderRole: "system",
      senderName: "System",
      message: `📞 Customer Care Agent (${req.user.name || "Agent"}) started a voice call.`,
      type: "system",
    });
    if (io) io.to(`ticket_${ticket._id}`).emit("new_message", { message: systemMsg });
  } catch (err) {
    console.error("[WebRTC] Error saving system message:", err.message);
  }

  return res.status(201).json({ success: true, session });
};

/**
 * Handle call lifecycle actions: accept, decline, cancel, end
 */
export const handleCallAction = async (req, res) => {
  const callId = req.body.callId || req.body.callSessionId;
  let action = req.body.action;
  if (action === "hangup") action = "end";

  if (!callId || !action) {
    return res.status(400).json({ error: "callId and action are required" });
  }

  const validActions = ["accept", "decline", "cancel", "end"];
  if (!validActions.includes(action)) {
    return res.status(400).json({ error: `Invalid action. Must be one of: ${validActions.join(", ")}` });
  }

  const currentUserId = req.user?._id || req.user?.id;
  const session = await CallSession.findById(callId);
  if (!session) {
    return res.status(404).json({ error: "Call session not found" });
  }

  // Authorization: Must be participant or admin
  const isParticipant =
    session.userId?.toString() === currentUserId.toString() ||
    session.agentId?.toString() === currentUserId.toString() ||
    req.user.isAdmin ||
    req.user.isSuperAdmin;

  if (!isParticipant) {
    return res.status(403).json({ error: "Unauthorized: You are not a participant in this call" });
  }

  const io = req.app.get("io");
  const ticketId = session.ticketId.toString();

  if (action === "accept") {
    session.status = "in-progress";
    session.answeredAt = new Date();
    await session.save();

    if (io) {
      const payload = {
        callId: session._id.toString(),
        ticketId,
        acceptedBy: currentUserId.toString(),
      };
      io.to(`ticket_${ticketId}`).emit("call:accepted", payload);
      if (session.userId) io.to(`user-${session.userId}`).emit("call:accepted", payload);
      if (session.agentId) io.to(`user-${session.agentId}`).emit("call:accepted", payload);
    }
  } else if (action === "decline") {
    session.status = "rejected";
    session.endedAt = new Date();
    await session.save();

    if (io) {
      const payload = {
        callId: session._id.toString(),
        ticketId,
        declinedBy: currentUserId.toString(),
      };
      io.to(`ticket_${ticketId}`).emit("call:declined", payload);
      if (session.userId) io.to(`user-${session.userId}`).emit("call:declined", payload);
      if (session.agentId) io.to(`user-${session.agentId}`).emit("call:declined", payload);
    }
  } else if (action === "cancel") {
    session.status = "cancelled";
    session.endedAt = new Date();
    await session.save();

    if (io) {
      const payload = {
        callId: session._id.toString(),
        ticketId,
        cancelledBy: currentUserId.toString(),
      };
      io.to(`ticket_${ticketId}`).emit("call:cancelled", payload);
      if (session.userId) io.to(`user-${session.userId}`).emit("call:cancelled", payload);
      if (session.agentId) io.to(`user-${session.agentId}`).emit("call:cancelled", payload);
    }
  } else if (action === "end") {
    session.status = "completed";
    session.endedAt = new Date();
    if (session.answeredAt) {
      session.duration = Math.max(0, Math.round((session.endedAt.getTime() - session.answeredAt.getTime()) / 1000));
    }
    await session.save();

    if (io) {
      const payload = {
        callId: session._id.toString(),
        ticketId,
        endedBy: currentUserId.toString(),
        duration: session.duration,
      };
      io.to(`ticket_${ticketId}`).emit("call:ended", payload);
      if (session.userId) io.to(`user-${session.userId}`).emit("call:ended", payload);
      if (session.agentId) io.to(`user-${session.agentId}`).emit("call:ended", payload);
    }
  }

  return res.json({ success: true, session });
};

/**
 * Returns any active or pending call session for a given ticket
 */
export const getActiveTicketCall = async (req, res) => {
  const { ticketId } = req.params;
  const currentUserId = req.user?._id || req.user?.id;

  const ticket = await Ticket.findById(ticketId);
  if (!ticket) {
    return res.status(404).json({ error: "Ticket not found" });
  }

  // Authorization check
  const isOwner = ticket.userId?.toString() === currentUserId.toString();
  const isAssigned = ticket.assignedAgent?.agentId?.toString() === currentUserId.toString();
  const isAdmin = Boolean(req.user.isAdmin || req.user.isSuperAdmin || req.user.role === "admin");

  if (!isOwner && !isAssigned && !isAdmin) {
    return res.status(403).json({ error: "Unauthorized to view calls for this ticket" });
  }

  const activeCall = await CallSession.findOne({
    ticketId,
    status: { $in: ["requested", "ringing", "in-progress", "answered"] },
  }).sort({ createdAt: -1 });

  return res.json({ success: true, call: activeCall || null });
};

/**
 * Returns pending call requests for agent dashboard
 */
export const getAgentPendingCallRequests = async (req, res) => {
  const currentUserId = req.user?._id || req.user?.id;
  const isAdmin = Boolean(req.user.isAdmin || req.user.isSuperAdmin || req.user.role === "admin");

  const query = {
    status: "requested",
  };

  if (!isAdmin) {
    query.agentId = currentUserId;
  }

  const requests = await CallSession.find(query)
    .populate("ticketId", "ticketNumber subject status userName userId")
    .sort({ createdAt: -1 });

  return res.json({ success: true, requests });
};
