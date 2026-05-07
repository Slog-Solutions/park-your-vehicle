const mongoose = require("mongoose");

const callSessionSchema = new mongoose.Schema(
  {
    ticketId: { type: mongoose.Schema.Types.ObjectId, ref: "Ticket", required: true, index: true },
    userId: {
  type: mongoose.Schema.Types.ObjectId,
  ref: "ParkFinderSecondUser",
  required: true
},
    userPhone: { type: String, required: true },
    agentId: {
  type: mongoose.Schema.Types.ObjectId,
  ref: "ParkFinderSecondUser",
  default: null
},
    agentPhone: { type: String, default: null },
    callSid: { type: String, unique: true, sparse: true },
    maskedUserNumber: { type: String }, // Twilio proxy number shown to agent
    maskedAgentNumber: { type: String }, // Twilio proxy number shown to user
    status: {
      type: String,
      enum: ["initiated", "ringing", "answered", "completed", "failed", "no-answer"],
      default: "initiated",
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
export const CallSession= mongoose.model("CallSession", callSessionSchema);
