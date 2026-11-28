import { CallSession } from "../models/CallSession.js";

/**
 * Register WebRTC voice calling socket events for signaling, audio state, and disconnect handling.
 * @param {import("socket.io").Server} io
 * @param {import("socket.io").Socket} socket
 * @param {Object} context
 */
export const registerWebRTCSocketHandlers = (io, socket, { socketUserId, socketUserName, socketUserRole }) => {
  // WebRTC Signaling Exchange (Offer, Answer, ICE Candidates)
  socket.on("call:signal", async ({ ticketId, callId, type, data, target }) => {
    try {
      if (!ticketId || !type) return;

      const payload = {
        ticketId,
        callId,
        type, // "offer" | "answer" | "candidate"
        data,
        senderId: socketUserId,
        senderName: socketUserName,
      };

      let emitter = socket.to(`ticket_${ticketId}`);
      if (target) {
        emitter = emitter.to(`user-${target}`);
      }
      emitter.emit("call:signal", payload);
    } catch (err) {
      console.error("[WebRTC Socket] call:signal error:", err.message);
    }
  });

  // Microphone Mute / Unmute State Sync
  socket.on("call:mute", ({ ticketId, isMuted }) => {
    if (!ticketId) return;
    socket.to(`ticket_${ticketId}`).emit("call:peer_mute_change", {
      userId: socketUserId,
      isMuted: Boolean(isMuted),
    });
  });

  // Participant Busy State
  socket.on("call:busy", ({ ticketId, callId }) => {
    if (!ticketId) return;
    socket.to(`ticket_${ticketId}`).emit("call:busy", {
      ticketId,
      callId,
      userId: socketUserId,
    });
  });

  // Direct Socket Hangup / Termination fallback
  socket.on("call:hangup", async ({ ticketId, callId }) => {
    try {
      if (!ticketId) return;

      if (callId) {
        const session = await CallSession.findById(callId);
        if (session && ["requested", "ringing", "in-progress", "answered"].includes(session.status)) {
          session.status = "completed";
          session.endedAt = new Date();
          if (session.answeredAt) {
            session.duration = Math.max(
              0,
              Math.round((session.endedAt.getTime() - session.answeredAt.getTime()) / 1000)
            );
          }
          await session.save();
        }
      }

      socket.to(`ticket_${ticketId}`).emit("call:ended", {
        ticketId,
        callId,
        endedBy: socketUserId,
      });
    } catch (err) {
      console.error("[WebRTC Socket] call:hangup error:", err.message);
    }
  });

  // Cleanup on disconnect if participant drops
  socket.on("disconnect", async () => {
    if (!socketUserId) return;
    try {
      const activeCalls = await CallSession.find({
        $or: [{ userId: socketUserId }, { agentId: socketUserId }],
        status: { $in: ["requested", "ringing", "in-progress", "answered"] },
      });

      for (const call of activeCalls) {
        call.status = "ended";
        call.endedAt = new Date();
        if (call.answeredAt) {
          call.duration = Math.max(
            0,
            Math.round((call.endedAt.getTime() - call.answeredAt.getTime()) / 1000)
          );
        }
        await call.save();

        io.to(`ticket_${call.ticketId}`).emit("call:peer_disconnected", {
          ticketId: call.ticketId.toString(),
          callId: call._id.toString(),
          disconnectedUserId: socketUserId,
        });
      }
    } catch (err) {
      console.error("[WebRTC Socket] Disconnect cleanup error:", err.message);
    }
  });
};
