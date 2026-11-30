import mongoose from "mongoose";
import dotenv from "dotenv";
import { Ticket } from "../models/Ticket.js";
import { generateTicketNumber } from "../utils/ticketIdGenerator.js";

dotenv.config();

export const runTicketBackfill = async () => {
  const needsBackfill = await Ticket.find({
    $or: [{ ticketNumber: { $exists: false } }, { ticketNumber: null }, { ticketNumber: "" }],
  }).sort({ createdAt: 1 });

  console.log(`[Migration] Found ${needsBackfill.length} tickets needing ticketNumber backfill`);

  for (const ticket of needsBackfill) {
    const ticketNumber = await generateTicketNumber(ticket.createdAt || new Date());
    await Ticket.updateOne(
      { _id: ticket._id },
      {
        $set: {
          ticketNumber,
          // Backfill initial creation history if empty
          ...(ticket.history && ticket.history.length === 0
            ? {
                history: [
                  {
                    action: "created",
                    performedBy: {
                      userId: ticket.userId,
                      userName: ticket.userName,
                      role: ticket.userRole || "buyer",
                    },
                    timestamp: ticket.createdAt || new Date(),
                    details: "Ticket created by reporter",
                    fromStatus: null,
                    toStatus: ticket.status || "open",
                  },
                ],
              }
            : {}),
        },
      }
    );
    console.log(`[Migration] Backfilled ticket ${ticket._id} -> ${ticketNumber}`);
  }

  // Ensure index is created
  await Ticket.syncIndexes();
  console.log(`[Migration] Ticket backfill and index sync completed successfully`);
};

// If run directly via CLI
if (process.argv[1]?.endsWith("backfillTicketNumbers.js")) {
  const uri = process.env.MONGO_URI || process.env.MONGODB_URI;
  if (!uri) {
    console.error("MONGO_URI not defined");
    process.exit(1);
  }
  mongoose
    .connect(uri)
    .then(async () => {
      await runTicketBackfill();
      process.exit(0);
    })
    .catch((err) => {
      console.error("Migration failed:", err);
      process.exit(1);
    });
}
