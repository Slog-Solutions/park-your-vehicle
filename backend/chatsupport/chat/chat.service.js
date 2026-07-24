import {Message} from "../../models/Message.js";
import notificationQueue from "../../chatsupport/queues/notification.queue.js";
import { respond } from "../ai/ai.service.js";
import {Ticket} from "../../models/Ticket.js";


const toObjectId = (id) => {
  if (!id || id === "ai-bot" || id === "system") return null;
  try {
    return new (Message.db.base.Types.ObjectId)(id);
  } catch {
    return null;
  }
};

export const saveMessage = async ({ ticketId, senderId, senderRole, senderName, message, type = "text", metadata = {} }) => {
  const safeId = toObjectId(senderId);
  const msg = await Message.create({ ticketId, senderId: safeId, senderRole, senderName, message, type, metadata });

  await notificationQueue.add("new_message", {
    ticketId: ticketId.toString(),
    senderId,
    senderName,
    senderRole,
    preview: message.substring(0, 80),
  });

  return msg;
};

export const getMessages = async (ticketId, { page, limit }) => {
  const skip = (page - 1) * limit;
  const [messages, total] = await Promise.all([
    Message.find({ ticketId }).sort({ createdAt: 1 }).skip(skip).limit(limit).lean(),
    Message.countDocuments({ ticketId }),
  ]);
  return { messages, pagination: { page, limit, total, pages: Math.ceil(total / limit) } };
};

export const markMessagesRead = async (ticketId, userId) => {
  await Message.updateMany(
    { ticketId, readBy: { $nin: [userId] } },
    { $addToSet: { readBy: userId } }
  );
};

export const handleIncomingMessage = async ({ ticketId, senderId, senderRole, senderName, message }) => {
  const ticket = await Ticket.findById(ticketId).lean();

  let resolvedName = senderName;
  if ((!resolvedName || resolvedName === "User") && ticket?.userName) {
    resolvedName = ticket.userName;
  }

  const userMsg = await saveMessage({ ticketId, senderId, senderRole, senderName: resolvedName, message });

  // Non-buyer senders never trigger the AI bot
  if (senderRole === "agent" || senderRole === "seller" || senderRole === "captain" || senderRole === "ai" || senderRole === "system") {
    return { userMsg, aiMsg: null, escalated: false };
  }

  // Skip AI if user disabled AI, or a human agent is assigned, or a human has replied, or system escalation has ALREADY been sent once for this ticket
  const agentAlreadyAssigned = ticket?.assignedAgent?.agentId;
  const humanMsgExists = await Message.exists({
    ticketId,
    senderRole: { $in: ["agent", "captain", "seller"] }
  });
  const systemMsgExists = await Message.exists({
    ticketId,
    senderRole: "system"
  });

  if (ticket?.aiDisabled || agentAlreadyAssigned || humanMsgExists || systemMsgExists) {
    return { userMsg, aiMsg: null, escalated: false };
  }

  const aiResult = await respond(message, ticketId, senderId);

  if (aiResult.confidence === "high") {
    const aiMsg = await saveMessage({
      ticketId,
      senderId: null,
      senderRole: "ai",
      senderName: "Parking Support AI",
      message: aiResult.answer,
      type: "ai",
      metadata: { confidence: aiResult.confidence, matchedFaq: aiResult.matchedFaq },
    });
    return { userMsg, aiMsg, escalated: false };
  }

  const systemMsg = await saveMessage({
    ticketId,
    senderId: null,
    senderRole: "system",
    senderName: "System",
    message: "I've marked this ticket for live agent review. Continue chatting here, and if it is still unresolved you can request a masked support call.",
    type: "system",
  });

  await notificationQueue.add("escalate_to_agent", {
    ticketId: ticketId.toString(),
    userId: senderId,
    reason: "ai_low_confidence",
  });

  return { userMsg, aiMsg: systemMsg, escalated: true };
};
