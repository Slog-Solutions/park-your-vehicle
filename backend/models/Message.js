import mongoose from "mongoose";

const messageSchema = new mongoose.Schema(
  {
    ticketId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Ticket",
      required: true,
      index: true
    },

    senderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "ParkFinderSecondUser",
      required: true
    },

    senderRole: {
      type: String,
      enum: ["buyer", "seller", "agent", "ai", "system"],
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

export const Message = mongoose.model("Message", messageSchema);