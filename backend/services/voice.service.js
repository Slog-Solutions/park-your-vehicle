import {CallSession} from "../models/CallSession.js";
import {Ticket} from "../models/Ticket.js";
import { getExotelClient, getExotelStatusCallbackUrl } from "../config/exotel.js";
import { saveMessage } from "../services/chat.service.js";
import notificationQueue from "../jobs/supportNotification.queue.js";
import { logger } from '../utils/logger.js';

const readEnv = (key) => {
  const value = process.env[key];
  return typeof value === "string" ? value.trim() : "";
};

export const initiateCall = async ({ ticketId, userId, userPhone, agentId, agentPhone }) => {
  const exotel = getExotelClient();
  const supportAgentPhone = (agentPhone || readEnv("SUPPORT_AGENT_PHONE")).trim();
  const exotelPhoneNumber = readEnv("EXOTEL_PHONE_NUMBER");
  const statusCallbackUrl = getExotelStatusCallbackUrl();

  const session = await CallSession.create({
    ticketId,
    userId,
    userPhone,
    agentId: agentId || null,
    agentPhone: supportAgentPhone || null,
    maskedAgentNumber: exotelPhoneNumber || null,
    status: "initiated",
    startedAt: new Date(),
  });

  if (!exotel) {
    await session.updateOne({ callSid: `SIMULATED_${session._id}`, status: "ringing" });
    logger.info(`[VOICE] Simulated call for session ${session._id}`);
    return session;
  }

  try {
    if (!supportAgentPhone) {
      throw Object.assign(new Error("SUPPORT_AGENT_PHONE is not configured"), { status: 500 });
    }
    if (!exotelPhoneNumber) {
      throw Object.assign(new Error("EXOTEL_PHONE_NUMBER is not configured"), { status: 500 });
    }
    if (!statusCallbackUrl) {
      throw Object.assign(new Error("Set BASE_URL or EXOTEL_STATUS_WEBHOOK_URL for Exotel callbacks"), { status: 500 });
    }

    const call = await exotel.calls.create({
      from: userPhone,
      to: supportAgentPhone,
      callerId: exotelPhoneNumber,
      statusCallback: statusCallbackUrl,
      record: process.env.EXOTEL_RECORD_CALLS === "true",
    });

    const callSid = call.Sid || call.sid || `EXOTEL_${session._id}`;
    await session.updateOne({ callSid, status: "ringing" });

    await saveMessage({
      ticketId,
      senderId: "system",
      senderRole: "system",
      senderName: "System",
      message: "📞 A support call has been initiated. You should receive a call shortly.",
      type: "system",
    });

    await notificationQueue.add("call_initiated", {
      ticketId: ticketId.toString(),
      userId,
      sessionId: session._id.toString(),
    });

    return { ...session.toObject(), callSid };
  } catch (err) {
    await session.updateOne({ status: "failed" });
    const status = err.status || 502;
    throw Object.assign(new Error(`Exotel call failed: ${err.message}`), { status });
  }
};

export const getCallSession = async (sessionId) => CallSession.findById(sessionId).lean();

export const getCallsByTicket = async (ticketId) =>
  CallSession.find({ ticketId }).sort({ createdAt: -1 }).lean();

export const handleStatusCallback = async ({ CallSid, Status, Duration, RecordingUrl }) => {
  const statusMap = {
    "in-progress": "answered",
    completed: "completed",
    failed: "failed",
    "no-answer": "no-answer",
    busy: "failed",
  };

  const update = { status: statusMap[Status] || Status };

  if (Status === "in-progress") update.answeredAt = new Date();
  if (Status === "completed") {
    update.endedAt = new Date();
    if (Duration) update.duration = parseInt(Duration);
    if (RecordingUrl) update.recordingUrl = RecordingUrl;
  }

  const session = await CallSession.findOneAndUpdate({ callSid: CallSid }, update, { new: true });
  if (!session) return;

  if (Status === "completed") {
    await Ticket.findByIdAndUpdate(session.ticketId, { status: "pending" });
    await saveMessage({
      ticketId: session.ticketId.toString(),
      senderId: "system",
      senderRole: "system",
      senderName: "System",
      message: `📞 Call ended. Duration: ${Math.round((parseInt(Duration) || 0) / 60)} min ${(parseInt(Duration) || 0) % 60} sec.`,
      type: "system",
    });

    await notificationQueue.add("call_completed", {
      ticketId: session.ticketId.toString(),
      userId: session.userId,
      duration: Duration,
      sessionId: session._id.toString(),
    });
  }

  return session;
};
