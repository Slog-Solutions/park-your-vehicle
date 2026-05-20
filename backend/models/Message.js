import mongoose from "mongoose";

const messageSchema = new mongoose.Schema(
  {
    ticketId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Ticket",
      required: false,
      default: null,
      index: true
    },

    sessionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "SupportSession",
      required: false,
      default: null,
      index: true
    },

    // Separate thread id for direct booking chats between buyer and seller.
    bookingChatId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "BookingChat",
      required: false,
      default: null,
      index: true
    },

    senderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "ParkFinderSecondUser",
      required: false,
      default: null
    },

    senderRole: {
      type: String,
      enum: ["buyer", "seller", "agent", "captain", "ai", "system"],
      required: true
    },

    senderName: {
      type: String,
      required: true
    },

    message: {
      type: String,
      required: true,
      trim: true
    },

    type: {
      type: String,
      enum: ["text", "system", "ai", "file"],
      default: "text"
    },

    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: {}
    },

    readBy: [{
      type: mongoose.Schema.Types.ObjectId,
      ref: "ParkFinderSecondUser"
    }],

    isDeleted: {
      type: Boolean,
      default: false
    }
  },
  { timestamps: true }
);

messageSchema.index({ ticketId: 1, createdAt: 1 });
messageSchema.index({ sessionId: 1, createdAt: 1 });
messageSchema.index({ bookingChatId: 1, createdAt: 1 });

messageSchema.pre("validate", function (next) {
  if (!this.ticketId && !this.sessionId && !this.bookingChatId) {
    return next(new Error("Either ticketId, sessionId, or bookingChatId is required"));
  }
  next();
});

export const Message = mongoose.model("Message", messageSchema);
