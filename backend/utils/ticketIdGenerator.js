import crypto from "crypto";
import mongoose from "mongoose";
import { Ticket } from "../models/Ticket.js";

/**
 * Generates a collision-safe, human-readable unique Ticket ID.
 * Format: TKT-YYYYMMDD-XXXXX
 * Example: TKT-20261022-A7K92
 *
 * @param {Date|string} [date] - Creation date of the ticket (defaults to now)
 * @returns {Promise<string>} Unique ticket number
 */
export const generateTicketNumber = async (date = new Date()) => {
  const d = new Date(date);
  const yyyy = d.getUTCFullYear();
  const mm = String(d.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(d.getUTCDate()).padStart(2, "0");
  const dateStr = `${yyyy}${mm}${dd}`;

  // Use uppercase characters, excluding easily confused characters (e.g. 0/O, 1/I)
  const charset = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";

  for (let attempt = 0; attempt < 15; attempt++) {
    let suffix = "";
    const randomBytes = crypto.randomBytes(6);
    for (let i = 0; i < 5; i++) {
      suffix += charset[randomBytes[i] % charset.length];
    }

    const candidate = `TKT-${dateStr}-${suffix}`;

    // If MongoDB is actively connected, enforce collision check against DB
    if (mongoose.connection && mongoose.connection.readyState === 1) {
      const exists = await Ticket.exists({ ticketNumber: candidate });
      if (!exists) {
        return candidate;
      }
    } else {
      return candidate;
    }
  }

  // Fallback timestamp-based unique ID in improbable case of 15 collisions
  const timeSuffix = Date.now().toString(36).toUpperCase().slice(-5);
  return `TKT-${dateStr}-${timeSuffix}`;
};
