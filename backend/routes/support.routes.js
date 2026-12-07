import express from "express";
import jwt from "jsonwebtoken";
import { respond } from "../services/ai.service.js";
import User from "../models/User.js";
import { Message } from "../models/Message.js";
import { SupportSession } from "../models/SupportSession.js";
import { asyncHandler } from "../middlewares/error.middleware.js";

const router = express.Router();

const DISSATISFACTION_SIGNALS = [
  "not satisfied",
  "not helpful",
  "not solved",
  "didn't help",
  "didnt help",
  "still issue",
  "still not working",
  "talk to agent",
  "live agent",
  "human agent",
  "real person",
  "connect me",
  "agent se baat",
  "insan se baat",
  "call support",
];

const resolveRole = (user) => {
  if (user?.role === "agent" || user?.role === "admin" || user?.isAdmin) return "agent";
  if (user?.role === "seller") return "seller";
  return "buyer";
};

const resolveUserFromAuth = async (authHeader) => {
  try {
    if (!authHeader?.startsWith("Bearer ")) return null;
    const token = authHeader.split(" ")[1];
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(decoded.id).select("name email phone role isAdmin").lean();
    return user || null;
  } catch {
    return null;
  }
};

const toObjectId = (id) => {
  if (!id || id === "system" || id === "ai-bot") return null;
  try {
    return new Message.db.base.Types.ObjectId(id);
  } catch {
    return null;
  }
};

const saveSupportMessage = async ({
  sessionId,
  ticketId = null,
  senderId,
  senderRole,
  senderName,
  message,
  type = "text",
  metadata = {},
}) => Message.create({
  sessionId,
  ticketId,
  senderId: toObjectId(senderId),
  senderRole,
  senderName,
  message,
  type,
  metadata,
});

const canAccessSession = (session, user) => {
  if (!session) return false;
  if (!session.userId) return true;
  return session.userId.toString() === (user?._id || user?.id)?.toString();
};

const shouldPromptTicket = (message, aiResult, userTurnCount) => {
  const lower = message.toLowerCase();
  if (DISSATISFACTION_SIGNALS.some((signal) => lower.includes(signal))) return true;
  if (aiResult?.escalate) return true;
  if (aiResult?.confidence === "low") return true;
  return userTurnCount >= 4;
};

const adaptPreTicketAnswer = (answer = "") =>
  answer
    .replace(/tap the .*call support.*button below/gi, "create a support ticket to connect with a live agent")
    .replace(/call support/gi, "create a support ticket for live support");

router.post("/sessions", asyncHandler(async (req, res) => {
  const user = await resolveUserFromAuth(req.headers.authorization);
  const session = await SupportSession.create({
    userId: user?._id || null,
    source: req.body?.source || "widget",
    lastMessageAt: new Date(),
  });

  res.status(201).json({ success: true, session });
}));

router.get("/sessions/:sessionId/messages", asyncHandler(async (req, res) => {
  const user = await resolveUserFromAuth(req.headers.authorization);
  const session = await SupportSession.findById(req.params.sessionId).lean();
  if (!session) return res.status(404).json({ error: "Support session not found" });
  if (!canAccessSession(session, user)) return res.status(403).json({ error: "Forbidden" });

  const messages = await Message.find({ sessionId: session._id }).sort({ createdAt: 1 }).lean();
  res.json({ success: true, session, messages });
}));

router.post("/sessions/:sessionId/messages", asyncHandler(async (req, res) => {
  const { message } = req.body;
  if (!message?.trim()) return res.status(400).json({ error: "message is required" });

  const user = await resolveUserFromAuth(req.headers.authorization);
  const session = await SupportSession.findById(req.params.sessionId);
  if (!session) return res.status(404).json({ error: "Support session not found" });
  if (!canAccessSession(session.toObject(), user)) return res.status(403).json({ error: "Forbidden" });

  const senderId = (user?._id || user?.id)?.toString() || null;
  const senderRole = resolveRole(user);
  const senderName = user?.name || user?.email || "User";

  const userMessage = await saveSupportMessage({
    sessionId: session._id,
    senderId,
    senderRole,
    senderName,
    message: message.trim(),
  });

  const userTurnCount = await Message.countDocuments({
    sessionId: session._id,
    senderRole: { $in: ["buyer", "seller"] },
  });

  const aiResult = await respond(message.trim(), `support_session:${session._id}`, senderId, {
    action: req.body?.action && typeof req.body.action === "object" ? req.body.action : null,
  });
  const botMessage = await saveSupportMessage({
    sessionId: session._id,
    senderId: null,
    senderRole: "ai",
    senderName: "Parking Support AI",
    message: adaptPreTicketAnswer(aiResult.answer),
    type: "ai",
    metadata: {
      confidence: aiResult.confidence,
      matchedIntent: aiResult.matchedIntent,
      preTicket: true,
      card: aiResult.card || null,
    },
  });

  const showTicketOption = shouldPromptTicket(message, aiResult, userTurnCount);
  let systemMessage = null;

  if (showTicketOption) {
    session.status = "ticket_prompted";
    systemMessage = await saveSupportMessage({
      sessionId: session._id,
      senderId: null,
      senderRole: "system",
      senderName: "System",
      message: user
        ? "If this doesn't solve your issue, create a support ticket and a live agent will continue the conversation."
        : "Log in and create a support ticket if you'd like a live agent to continue this conversation.",
      type: "system",
      metadata: { action: "create_ticket" },
    });
  } else {
    session.status = "ai_active";
  }

  session.lastMessageAt = new Date();
  await session.save();

  res.status(201).json({
    success: true,
    session,
    message: userMessage,
    aiMessage: botMessage,
    card: aiResult.card || null,
    systemMessage,
    showTicketOption,
    suggestedSubject: message.trim().slice(0, 120),
  });
}));

// Backward-compatible lightweight route for any older UI still posting here.
router.post("/chat", asyncHandler(async (req, res) => {
  const { message, sessionId, resetContext, location, locationError, action } = req.body;
  if (!message?.trim()) return res.status(400).json({ error: "Message is required" });

  const user = await resolveUserFromAuth(req.headers.authorization);
  const cleanSess = sessionId ? String(sessionId).slice(0, 64) : null;
  const scope =
    user?._id && cleanSess
      ? `user:${user._id.toString()}:sess:${cleanSess}`
      : cleanSess
      ? `sess:${cleanSess}`
      : user?._id?.toString() || req.ip || "anonymous";
  const ctxKey = `legacy_support:${scope}`;
  const result = await respond(message.trim(), ctxKey, user?._id?.toString() || null, {
    resetContext: Boolean(resetContext),
    location: location && typeof location.lat === "number" && typeof location.lng === "number" ? location : null,
    locationError: typeof locationError === "string" ? locationError : null,
    action: action && typeof action === "object" ? action : null,
  });
  res.json({
    response: adaptPreTicketAnswer(result.answer),
    matchedIntent: result.matchedIntent,
    parkingId: result.parkingId || null,
    card: result.card || null,
    data: result.data || null,
    source: result.source || null,
    as_of: result.as_of || null,
    schema_version: result.schema_version || 1,
    context: result.context || null,
    error: result.error || null,
    clarification: result.clarification || null,
  });
}));

export default router;
