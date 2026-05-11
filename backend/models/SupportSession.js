import mongoose from "mongoose";

const supportSessionSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "ParkFinderSecondUser",
      default: null,
      index: true,
    },
    status: {
      type: String,
      enum: ["ai_active", "ticket_prompted", "ticket_created", "closed"],
      default: "ai_active",
      index: true,
    },
    linkedTicketId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Ticket",
      default: null,
      index: true,
    },
    lastMessageAt: {
      type: Date,
      default: null,
    },
    source: {
      type: String,
      enum: ["widget", "page", "api"],
      default: "widget",
    },
    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
  },
  { timestamps: true }
);

supportSessionSchema.index({ userId: 1, status: 1, updatedAt: -1 });

export const SupportSession =
  mongoose.models.SupportSession ||
  mongoose.model("SupportSession", supportSessionSchema);
