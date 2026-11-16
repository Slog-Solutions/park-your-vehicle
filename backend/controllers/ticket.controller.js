import {
  createTicket as create,
  getUserTickets as fetchUserTickets,
  getTicketById,
  updateTicketStatus,
  assignAgent as assign,
  getOpenTickets,
  getAllTickets,
  getSellerTickets as fetchSellerTickets,
  getCaptainTickets as fetchCaptainTickets,
} from "../services/ticket.service.js";
import User from "../models/User.js";
import Booking from "../models/Booking.js";
import { Ticket } from "../models/Ticket.js";
import { SupportSession } from "../models/SupportSession.js";
import { Message } from "../models/Message.js";
import HiredCaptain from "../models/captain.models.js";

// ── helpers ───────────────────────────────────────────────────────────────────

// Find the captain whose pincode range covers the given zipCode.
// Returns { captainId, captainName } where captainId is the captain's User._id
// (the same _id they log in with, so getCaptainQueue finds them).
const resolveCaptainFromZipCode = async (zipCode) => {
  if (!zipCode) return null;
  const pin = parseInt(zipCode, 10);
  if (isNaN(pin)) return null;
  try {
    // Do NOT filter by isVerified — default is false so newly hired captains
    // would never be found if we require isVerified:true.
    const captain = await HiredCaptain.findOne({
      "pincodeRange.from": { $lte: pin },
      "pincodeRange.to": { $gte: pin },
      isActive: true,
    }).populate("user", "_id name").lean();
    if (!captain) return null;

    // Prefer the linked User._id (matches their login JWT).
    // If user field is null, look up by email so we still get the correct _id.
    let captainUserId = captain.user?._id?.toString();
    if (!captainUserId && captain.email) {
      const userDoc = await User.findOne({ email: captain.email }).select("_id").lean();
      captainUserId = userDoc?._id?.toString();
    }
    // Final fallback: use HiredCaptain._id and getCaptainQueue will handle both.
    captainUserId = captainUserId || captain._id.toString();

    return {
      captainId: captainUserId,
      captainHiredId: captain._id.toString(), // stored so getCaptainQueue can match either
      captainName: captain.name || captain.user?.name || "Captain",
    };
  } catch {
    return null;
  }
};

// Resolve the seller (parking space owner/provider) from a booking ID
const resolveSellerFromBooking = async (bookingId) => {
  if (!bookingId) return null;
  try {
    const booking = await Booking.findById(bookingId)
      .populate("parkingSpace", "owner")
      .lean();
    if (!booking) return null;
    const sellerId = booking.providerId || booking.parkingSpace?.owner;
    if (!sellerId) return null;
    const seller = await User.findById(sellerId).select("name phone").lean();
    if (!seller) return null;
    return { sellerId: sellerId.toString(), sellerName: seller.name || "Parking Host", sellerPhone: seller.phone || null };
  } catch {
    return null;
  }
};

// ── controllers ───────────────────────────────────────────────────────────────

export const createTicket = async (req, res) => {
  const { subject, category, priority, metadata, supportSessionId, contactName } = req.body;
  const u = req.user || {};

  if (!subject) return res.status(400).json({ error: "subject is required" });

  let ticket = await create({
    userId: u._id || u.id,
    userRole: u.role && ["buyer", "seller"].includes(u.role) ? u.role : "buyer",
    userName: contactName || u.name || u.email || "User",
    userPhone: u.phone || undefined,
    subject,
    category,
    priority,
    metadata,
  });

  // ── Auto-link buyer to their seller and captain ───────────────────────────
  const bookingId = metadata?.bookingId || metadata?.supportItemId;

  let sellerInfo = null;
  let captainInfo = null;

  if (bookingId) {
    // Try to resolve seller from booking
    sellerInfo = await resolveSellerFromBooking(bookingId);

    // Try to resolve captain from the parking space zipCode in the booking
    try {
      const booking = await Booking.findById(bookingId)
        .populate("parkingSpace", "address")
        .lean();
      const zipCode = booking?.parkingSpace?.address?.zipCode
        || booking?.parkingSpace?.address?.pincodeNumber;
      captainInfo = await resolveCaptainFromZipCode(zipCode);
    } catch { /* non-fatal */ }
  }

  // Fallback: if no captain yet, use the user's own pincode from their profile
  if (!captainInfo) {
    try {
      const userDoc = await User.findById(u._id || u.id).select("pincode").lean();
      const zipCode = userDoc?.pincode;
      captainInfo = await resolveCaptainFromZipCode(zipCode);
    } catch { /* non-fatal */ }
  }

  const metaUpdate = {};
  // Only route to seller if explicitly marked as a direct seller dispute/inquiry
  if (sellerInfo && metadata?.isSellerDispute) {
    metaUpdate["metadata.sellerId"] = sellerInfo.sellerId;
    metaUpdate["metadata.sellerName"] = sellerInfo.sellerName;
  }
  if (captainInfo) {
    metaUpdate["metadata.captainId"] = captainInfo.captainId;
    metaUpdate["metadata.captainName"] = captainInfo.captainName;
    // Also store the HiredCaptain._id so getCaptainQueue can match either way
    if (captainInfo.captainHiredId && captainInfo.captainHiredId !== captainInfo.captainId) {
      metaUpdate["metadata.captainHiredId"] = captainInfo.captainHiredId;
    }
  }

  if (Object.keys(metaUpdate).length > 0) {
    const updatedTicket = await Ticket.findByIdAndUpdate(
      ticket._id,
      { $set: metaUpdate },
      { new: true }
    ).lean();
    if (updatedTicket) ticket = updatedTicket;
  }

  const io = req.app.get("io");
  if (io) {
    // Notify the SuperAdmin Support Workspace in real time
    io.to("support-admin").emit("new_buyer_ticket", {
      ticketId: ticket._id.toString(),
      buyerName: ticket.userName,
      subject: ticket.subject,
      category: ticket.category,
      createdAt: ticket.createdAt,
    });

    if (sellerInfo) {
      io.to(`seller-${sellerInfo.sellerId}`).emit("new_buyer_ticket", {
        ticketId: ticket._id.toString(),
        buyerName: ticket.userName,
        subject: ticket.subject,
        category: ticket.category,
        createdAt: ticket.createdAt,
      });
    }
    if (captainInfo) {
      io.to(`captain-${captainInfo.captainId}`).emit("new_user_ticket", {
        ticketId: ticket._id.toString(),
        userName: ticket.userName,
        subject: ticket.subject,
        category: ticket.category,
        createdAt: ticket.createdAt,
      });
      // Also emit to the HiredCaptain room if different
      if (captainInfo.captainHiredId && captainInfo.captainHiredId !== captainInfo.captainId) {
        io.to(`captain-${captainInfo.captainHiredId}`).emit("new_user_ticket", {
          ticketId: ticket._id.toString(),
          userName: ticket.userName,
          subject: ticket.subject,
          category: ticket.category,
          createdAt: ticket.createdAt,
        });
      }
    }
  }

  // ── Link to support session if provided ───────────────────────────────────
  if (supportSessionId) {
    const session = await SupportSession.findById(supportSessionId);
    if (session && (!session.userId || session.userId.toString() === (u._id || u.id)?.toString())) {
      session.status = "ticket_created";
      session.linkedTicketId = ticket._id;
      session.lastMessageAt = new Date();
      await session.save();

      await Message.updateMany(
        { sessionId: session._id, ticketId: null },
        { $set: { ticketId: ticket._id } }
      );
    }
  }

  res.status(201).json({ success: true, ticket });
};

export const getUserTickets = async (req, res) => {
  const { status, page = 1, limit = 20 } = req.query;
  const userId = req.user?._id || req.user?.id;
  const tickets = await fetchUserTickets(userId, { status, page: +page, limit: +limit });
  res.json({ success: true, ...tickets });
};

export const getTicket = async (req, res) => {
  const ticket = await getTicketById(req.params.ticketId, req.user);
  if (!ticket) return res.status(404).json({ error: "Ticket not found" });
  res.json({ success: true, ticket });
};

export const updateStatus = async (req, res) => {
  const { status } = req.body;
  const ticket = await updateTicketStatus(req.params.ticketId, status, req.user);

  // Notify all parties in real-time when ticket status changes or chat is ended
  const io = req.app.get("io");
  if (io && ticket) {
    const payload = {
      ticketId: req.params.ticketId,
      closedBy: req.user?.name || "Support",
      status,
      ticket,
    };

    io.to(`ticket_${req.params.ticketId}`).emit("ticket_status_change", payload);
    io.to("support-admin").emit("ticket_status_change", payload);
    if (status === "closed" || status === "resolved") {
      io.to(`ticket_${req.params.ticketId}`).emit("ticket_closed", payload);
      io.to("support-admin").emit("ticket_closed", payload);
    }

    if (ticket.userId) {
      io.to(`user-${ticket.userId}`).emit("ticket_status_change", payload);
      if (status === "closed" || status === "resolved") io.to(`user-${ticket.userId}`).emit("ticket_closed", payload);
    }
    if (ticket.metadata?.sellerId) {
      io.to(`seller-${ticket.metadata.sellerId}`).emit("ticket_status_change", payload);
      if (status === "closed" || status === "resolved") io.to(`seller-${ticket.metadata.sellerId}`).emit("ticket_closed", payload);
    }
    if (ticket.metadata?.captainId) {
      io.to(`captain-${ticket.metadata.captainId}`).emit("ticket_status_change", payload);
      if (status === "closed" || status === "resolved") io.to(`captain-${ticket.metadata.captainId}`).emit("ticket_closed", payload);
    }
    if (ticket.metadata?.captainHiredId && ticket.metadata.captainHiredId !== ticket.metadata.captainId) {
      io.to(`captain-${ticket.metadata.captainHiredId}`).emit("ticket_status_change", payload);
      if (status === "closed" || status === "resolved") io.to(`captain-${ticket.metadata.captainHiredId}`).emit("ticket_closed", payload);
    }
  }

  res.json({ success: true, ticket });
};

export const assignAgent = async (req, res) => {
  if (req.user?.role !== "agent" && req.user?.role !== "admin") {
    return res.status(403).json({ error: "Only agents can assign tickets" });
  }
  const { agentId, agentName } = req.body;
  const resolvedAgentId = agentId || req.user?.id;
  let resolvedAgentPhone = req.user?.phone || null;

  if (resolvedAgentId && resolvedAgentId.toString() !== (req.user?.id || req.user?._id)?.toString()) {
    const agentUser = await User.findById(resolvedAgentId).select("phone").lean();
    resolvedAgentPhone = agentUser?.phone || null;
  }

  const ticket = await assign(req.params.ticketId, {
    agentId: resolvedAgentId,
    agentName: agentName || req.user?.name,
    agentPhone: resolvedAgentPhone,
  });
  res.json({ success: true, ticket });
};

export const getAgentQueue = async (req, res) => {
  if (req.user?.role !== "agent" && req.user?.role !== "admin" && !req.user?.isSuperAdmin && !req.user?.isAdmin) {
    return res.status(403).json({ error: "Agents only" });
  }
  const { status, page = 1, limit = 50 } = req.query;
  const tickets = await getOpenTickets({ status, page: +page, limit: +limit });
  res.json({ success: true, ...tickets });
};

// Seller sees tickets from their buyers (where metadata.sellerId matches)
// SuperAdmin and Platform Admins see all tickets across the platform
export const getSellerQueue = async (req, res) => {
  const { status, page = 1, limit = 50 } = req.query;
  const isSuperAdminOrAdmin = !!(req.user?.isSuperAdmin || req.user?.isAdmin || req.user?.role === "admin" || req.user?.role === "agent");
  if (isSuperAdminOrAdmin) {
    const tickets = await getAllTickets({ status, page: +page, limit: +limit });
    return res.json({ success: true, ...tickets });
  }
  const sellerId = (req.user?._id || req.user?.id)?.toString();
  const tickets = await fetchSellerTickets(sellerId, { status, page: +page, limit: +limit });
  res.json({ success: true, ...tickets });
};

// Captain sees tickets routed to them by pincode range.
// Matches by User._id, HiredCaptain._id, or falls back to ALL open tickets
// when no captainId-matched tickets exist (handles imperfect routing).
export const getCaptainQueue = async (req, res) => {
  const { status, page = 1, limit = 20 } = req.query;
  const captainUserId = (req.user?._id || req.user?.id)?.toString();

  // Find the HiredCaptain doc linked to this user (by user, email, or phone)
  let hiredCaptainId = null;
  try {
    const hc = await HiredCaptain.findOne({
      $or: [
        { user: req.user?._id || req.user?.id },
        { email: req.user?.email },
        { phone: req.user?.phone },
      ],
    }).select("_id").lean();
    if (hc) hiredCaptainId = hc._id.toString();
  } catch { /* non-fatal */ }

  const captainIds = [captainUserId];
  if (hiredCaptainId && hiredCaptainId !== captainUserId) captainIds.push(hiredCaptainId);

  let result = await fetchCaptainTickets(captainIds, { status, page: +page, limit: +limit });

  // Fallback: if no tickets assigned to this captain yet (routing not set up or
  // pincode didn't match), return all platform tickets so closed history is preserved.
  if (result.tickets.length === 0) {
    result = await getOpenTickets({ status, page: +page, limit: +limit });
  }

  res.json({ success: true, ...result });
};
