import mongoose from "mongoose";

const callSessionSchema = new mongoose.Schema(
  {
    ticketId: { type: mongoose.Schema.Types.ObjectId, ref: "Ticket", required: true, index: true },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "ParkFinderSecondUser",
      required: true,
      index: true,
    },
    userPhone: { type: String, default: null },
    agentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "ParkFinderSecondUser",
      default: null,
      index: true,
    },
    agentPhone: { type: String, default: null },
    callType: {
      type: String,
      enum: ["webrtc", "phone"],
      default: "webrtc",
    },
    initiatedBy: {
      type: String,
      enum: ["user", "agent"],
      default: "user",
    },
    callSid: { type: String, unique: true, sparse: true },
    maskedUserNumber: { type: String }, // Proxy number if telephony used
    maskedAgentNumber: { type: String }, // Proxy number if telephony used
    status: {
      type: String,
      enum: [
        "requested",
        "initiated",
        "ringing",
        "answered",
        "in-progress",
        "completed",
        "failed",
        "no-answer",
        "rejected",
        "cancelled",
        "ended",
      ],
      default: "requested",
      index: true,
    },
    duration: { type: Number, default: 0 }, // seconds
    recordingUrl: { type: String, default: null },
    recordingSid: { type: String, default: null },
    startedAt: { type: Date },
    answeredAt: { type: Date },
    endedAt: { type: Date },
  },
  { timestamps: true }
);

callSessionSchema.index({ ticketId: 1, status: 1 });

export const CallSession = mongoose.model("CallSession", callSessionSchema);
