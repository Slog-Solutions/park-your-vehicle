import mongoose from 'mongoose'

const ticketSchema = new mongoose.Schema(
  {
    userId: {
  type: mongoose.Schema.Types.ObjectId,
  ref: "ParkFinderSecondUser",
  required: true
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
  default: null
},
      agentName: { type: String, default: null },
      agentPhone: { type: String, default: null },
      assignedAt: { type: Date, default: null },
    },
    resolvedAt: { type: Date, default: null },
    metadata: { type: mongoose.Schema.Types.Mixed, default: {} }, // bookingId, spotId etc. from your app
  },
  { timestamps: true }
);

ticketSchema.virtual("messages", {
  ref: "Message",
  localField: "_id",
  foreignField: "ticketId"
});

ticketSchema.virtual("calls", {
  ref: "CallSession",
  localField: "_id",
  foreignField: "ticketId"
});


ticketSchema.index({ userId: 1, status: 1 });
ticketSchema.index({ createdAt: -1 });

export  const Ticket= mongoose.model("Ticket", ticketSchema);
