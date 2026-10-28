import mongoose from 'mongoose';
import { generateTicketNumber } from '../utils/ticketIdGenerator.js';

const ticketHistorySchema = new mongoose.Schema(
  {
    action: { type: String, required: true },
    performedBy: {
      userId: { type: mongoose.Schema.Types.ObjectId, ref: "ParkFinderSecondUser", default: null },
      userName: { type: String, default: null },
      role: { type: String, default: null },
    },
    timestamp: { type: Date, default: Date.now },
    details: { type: String, default: null },
    fromStatus: { type: String, default: null },
    toStatus: { type: String, default: null },
  },
  { _id: false }
);

const ticketRatingSchema = new mongoose.Schema(
  {
    score: { type: Number, required: true, min: 1, max: 5 },
    feedback: { type: String, default: "", trim: true },
    ratedAt: { type: Date, default: Date.now },
    ratedBy: { type: mongoose.Schema.Types.ObjectId, ref: "ParkFinderSecondUser", required: true },
    agentId: { type: mongoose.Schema.Types.ObjectId, ref: "ParkFinderSecondUser", required: true },
  },
  { _id: false }
);

const ticketSchema = new mongoose.Schema(
  {
    ticketNumber: {
      type: String,
      unique: true,
      sparse: true,
      index: true,
      trim: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "ParkFinderSecondUser",
      required: true,
    },
    userRole: { type: String, enum: ["buyer", "seller"], default: "buyer" },
    userName: { type: String, default: "User" },
    userPhone: { type: String },
    subject: { type: String, required: true, trim: true },
    category: {
      type: String,
      enum: ["payment", "booking", "parking_issue", "account", "general"],
      default: "general",
    },
    status: {
      type: String,
      enum: ["open", "pending", "resolved", "closed"],
      default: "open",
      index: true,
    },
    priority: { type: String, enum: ["low", "medium", "high", "urgent"], default: "medium" },
    assignedAgent: {
      agentId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "ParkFinderSecondUser",
        default: null,
      },
      agentName: { type: String, default: null },
      agentPhone: { type: String, default: null },
      assignedAt: { type: Date, default: null },
      assignmentType: {
        type: String,
        enum: ["claimed", "admin_assigned", "auto_assigned", null],
        default: null,
      },
      assignedBy: {
        userId: { type: mongoose.Schema.Types.ObjectId, ref: "ParkFinderSecondUser", default: null },
        userName: { type: String, default: null },
        role: { type: String, default: null },
      },
    },
    firstResponseAt: { type: Date, default: null },
    resolvedAt: { type: Date, default: null },
    resolvedBy: {
      userId: { type: mongoose.Schema.Types.ObjectId, ref: "ParkFinderSecondUser", default: null },
      userName: { type: String, default: null },
      role: { type: String, default: null },
    },
    closedAt: { type: Date, default: null },
    closedBy: {
      userId: { type: mongoose.Schema.Types.ObjectId, ref: "ParkFinderSecondUser", default: null },
      userName: { type: String, default: null },
      role: { type: String, default: null },
    },
    resolutionSummary: { type: String, default: null },
    rating: { type: ticketRatingSchema, default: null },
    history: { type: [ticketHistorySchema], default: [] },
    metadata: { type: mongoose.Schema.Types.Mixed, default: {} }, // bookingId, spotId etc. from your app
  },
  { timestamps: true }
);

ticketSchema.virtual("messages", {
  ref: "Message",
  localField: "_id",
  foreignField: "ticketId",
});

ticketSchema.virtual("calls", {
  ref: "CallSession",
  localField: "_id",
  foreignField: "ticketId",
});

export const ACTIVE_TICKET_STATUSES = ["open", "pending"];

ticketSchema.index({ userId: 1, status: 1 });
ticketSchema.index({ createdAt: -1 });
ticketSchema.index({ status: 1, createdAt: -1 });
ticketSchema.index({ "assignedAgent.agentId": 1, status: 1 });
ticketSchema.index({ "assignedAgent.agentId": 1, createdAt: -1 });
ticketSchema.index({ "resolvedBy.userId": 1, status: 1 });
ticketSchema.index({ "rating.agentId": 1, "rating.score": 1 });

// Atomic database-level constraints for active tickets (resolved / closed tickets are exempt)
ticketSchema.index(
  { "metadata.bookingId": 1 },
  {
    unique: true,
    partialFilterExpression: {
      status: { $in: ACTIVE_TICKET_STATUSES },
      "metadata.bookingId": { $type: "string" },
    },
  }
);

ticketSchema.index(
  { userId: 1, "metadata.topicKey": 1 },
  {
    unique: true,
    partialFilterExpression: {
      status: { $in: ACTIVE_TICKET_STATUSES },
      "metadata.topicKey": { $type: "string" },
    },
  }
);

ticketSchema.pre("save", async function (next) {
  if (!this.ticketNumber) {
    try {
      this.ticketNumber = await generateTicketNumber(this.createdAt || new Date());
    } catch (err) {
      return next(err);
    }
  }
  next();
});

export const Ticket = mongoose.model("Ticket", ticketSchema);

