import mongoose from "mongoose";

const bookingChatSchema = new mongoose.Schema(
  {
    bookingId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "parkfindersecondBooking",
      required: true,
      unique: true,
      index: true,
    },
    buyerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "ParkFinderSecondUser",
      required: true,
      index: true,
    },
    sellerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "ParkFinderSecondUser",
      required: true,
      index: true,
    },
    parkingSpaceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "ParkfindersecondParkingSpace",
      default: null,
    },
    lastMessage: {
      type: String,
      default: "",
    },
    lastMessageAt: {
      type: Date,
      default: null,
    },
    lastMessageSenderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "ParkFinderSecondUser",
      default: null,
    },
    unreadCounts: {
      buyer: { type: Number, default: 0 },
      seller: { type: Number, default: 0 },
    },
  },
  { timestamps: true }
);

bookingChatSchema.index({ buyerId: 1, updatedAt: -1 });
bookingChatSchema.index({ sellerId: 1, updatedAt: -1 });

export default mongoose.models.BookingChat ||
  mongoose.model("BookingChat", bookingChatSchema);
