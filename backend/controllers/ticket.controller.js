import mongoose from "mongoose";
import {
  createTicket as create,
  getUserTickets as fetchUserTickets,
  getTicketById,
  updateTicketStatus,
  claimTicket as claim,
  assignAgent as assign,
  releaseTicket as release,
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
import { CallSession } from "../models/CallSession.js";
import HiredCaptain from "../models/captain.models.js";
import { generateTicketReportPdf } from "../utils/generateTicketReportPdf.js";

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

  let ticket;
  try {
    ticket = await create({
      userId: u._id || u.id,
      userRole: u.role && ["buyer", "seller"].includes(u.role) ? u.role : "buyer",
      userName: contactName || u.name || u.email || "User",
      userPhone: u.phone || undefined,
      subject,
      category,
      priority,
      metadata,
    });
  } catch (err) {
    if (err.statusCode === 409 || err.code?.startsWith("DUPLICATE_ACTIVE_TICKET")) {
      return res.status(409).json({
        error: err.message,
        message: err.message,
        code: err.code,
        existingTicket: err.existingTicket,
      });
    }
    throw err;
  }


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
      ticket,
    });

    // Notify all Customer Care Agents in real time
    io.to("customer-care").emit("new_ticket", {
      ticketId: ticket._id.toString(),
      ticket,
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
  if (!ticket) return res.status(404).json({ error: "Ticket not found or unauthorized" });
  res.json({ success: true, ticket });
};

// Customer Care agents claim unassigned tickets; concurrency-safe
export const claimTicket = async (req, res) => {
  const isAuthorized =
    req.user?.role === "customer_care" ||
    req.user?.role === "customercare" ||
    req.user?.role === "customer" ||
    req.user?.role === "agent" ||
    req.user?.isAdmin ||
    req.user?.isSuperAdmin ||
    req.user?.role === "admin";

  if (!isAuthorized) {
    return res.status(403).json({ error: "Access denied. Support role required to claim tickets." });
  }

  try {
    const result = await claim(req.params.ticketId, req.user);
    const ticket = result.ticket;

    const io = req.app.get("io");
    if (io && ticket) {
      const payload = {
        ticketId: ticket._id.toString(),
        agentId: req.user._id,
        agentName: req.user.name,
        assignedAt: ticket.assignedAgent?.assignedAt,
        ticket,
      };
      io.to(`ticket_${ticket._id}`).emit("agent_assigned", payload);
      io.to(`ticket_${ticket._id}`).emit("agent_joined", {
        ticketId: ticket._id.toString(),
        agentId: req.user._id,
        agentName: req.user.name || "Customer Care Agent",
      });
      io.to("customer-care").emit("agent_assigned", payload);
      io.to("support-admin").emit("agent_assigned", payload);
      if (ticket.userId) {
        io.to(`user-${ticket.userId}`).emit("agent_assigned", payload);
        io.to(`user-${ticket.userId}`).emit("agent_joined", {
          ticketId: ticket._id.toString(),
          agentId: req.user._id,
          agentName: req.user.name || "Customer Care Agent",
        });
      }
    }

    res.json({ success: true, ticket, alreadyClaimedBySelf: !!result.alreadyClaimedBySelf });
  } catch (err) {
    const status = err.status || 500;
    res.status(status).json({
      error: err.message || "Failed to claim ticket",
      alreadyClaimed: !!err.alreadyClaimed,
      assignedAgent: err.assignedAgent,
    });
  }
};

export const updateStatus = async (req, res) => {
  const { status, resolutionSummary, closingReason } = req.body;
  try {
    const ticket = await updateTicketStatus(
      req.params.ticketId,
      { status, resolutionSummary, closingReason },
      req.user
    );

    // Notify all parties in real-time when ticket status changes or is resolved
    const io = req.app.get("io");
    if (io && ticket) {
      const payload = {
        ticketId: ticket._id.toString(),
        closedBy: req.user?.name || "Support",
        status,
        ticket,
      };

      io.to(`ticket_${ticket._id}`).emit("ticket_status_change", payload);
      io.to("customer-care").emit("ticket_status_change", payload);
      io.to("support-admin").emit("ticket_status_change", payload);
      if (status === "closed" || status === "resolved") {
        io.to(`ticket_${ticket._id}`).emit("ticket_closed", payload);
        io.to("customer-care").emit("ticket_closed", payload);
        io.to("support-admin").emit("ticket_closed", payload);

        // Cancel any pending or ringing calls for this closed ticket
        try {
          CallSession.updateMany(
            { ticketId: ticket._id, status: { $in: ["requested", "ringing", "in-progress"] } },
            { status: "cancelled", endedAt: new Date() }
          ).exec();
        } catch (e) {
          console.warn("[Ticket] Error cancelling active calls on ticket close:", e);
        }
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
  } catch (err) {
    const status = err.status || 500;
    res.status(status).json({ error: err.message || "Failed to update ticket status" });
  }
};

export const assignAgent = async (req, res) => {
  if (!req.user?.isAdmin && !req.user?.isSuperAdmin && req.user?.role !== "admin") {
    return res.status(403).json({ error: "Only administrators can assign tickets to agents" });
  }
  const { agentId, agentName } = req.body;
  if (!agentId) return res.status(400).json({ error: "agentId is required" });

  const agentUser = await User.findById(agentId).select("name phone role").lean();
  if (!agentUser) return res.status(404).json({ error: "Agent not found" });

  try {
    const ticket = await assign(req.params.ticketId, {
      agentId,
      agentName: agentName || agentUser.name,
      agentPhone: agentUser.phone || null,
      user: req.user,
    });

    const io = req.app.get("io");
    if (io && ticket) {
      const payload = {
        ticketId: ticket._id.toString(),
        agentId,
        agentName: ticket.assignedAgent?.agentName,
        ticket,
      };
      io.to(`ticket_${ticket._id}`).emit("agent_assigned", payload);
      io.to("support-admin").emit("agent_assigned", payload);
      if (ticket.userId) io.to(`user-${ticket.userId}`).emit("agent_assigned", payload);
    }

    res.json({ success: true, ticket });
  } catch (err) {
    const status = err.status || 500;
    res.status(status).json({ error: err.message || "Failed to assign ticket" });
  }
};


export const getAgentQueue = async (req, res) => {
  const isAuthorized =
    req.user?.role === "agent" ||
    req.user?.role === "customer_care" ||
    req.user?.role === "customercare" ||
    req.user?.role === "customer" ||
    req.user?.role === "admin" ||
    req.user?.isSuperAdmin ||
    req.user?.isAdmin;

  if (!isAuthorized) {
    return res.status(403).json({ error: "Agents only" });
  }
  const { status, page = 1, limit = 50 } = req.query;
  const tickets = await getAllTickets({ status, page: +page, limit: +limit });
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

// Customer Care Portal ticket queue with section scoping and accurate statistics
export const getCustomerCareTickets = async (req, res) => {
  const isAuthorized =
    req.user?.role === "customer_care" ||
    req.user?.role === "customercare" ||
    req.user?.role === "customer" ||
    req.user?.isAdmin ||
    req.user?.isSuperAdmin ||
    req.user?.role === "admin" ||
    req.user?.role === "agent";

  if (!isAuthorized) {
    return res.status(403).json({ error: "Access denied. Customer Care or Admin role required." });
  }

  const { section = "all", status, search, priority, category, page = 1, limit = 20 } = req.query;
  const currentUserId = (req.user?._id || req.user?.id)?.toString();
  const isAdmin = !!(req.user?.isAdmin || req.user?.isSuperAdmin || req.user?.role === "admin" || req.user?.role === "superadmin");

  const query = {};

  if (section === "unassigned") {
    // Tickets eligible for assignment and have no Customer Care assignee
    query["assignedAgent.agentId"] = null;
    query.status = { $in: ["open", "pending"] };
  } else if (section === "assigned") {
    // Tickets currently assigned to the logged-in Customer Care agent and not yet resolved/closed
    query["assignedAgent.agentId"] = currentUserId;
    query.status = { $in: ["open", "pending"] };
  } else if (section === "resolved") {
    // Tickets that the agent actually resolved (strictly verified by resolvedBy.userId)
    if (isAdmin) {
      // Super Admin sees all resolved tickets across the platform
      query.status = { $in: ["resolved", "closed"] };
    } else {
      query["resolvedBy.userId"] = currentUserId;
      query.status = { $in: ["resolved", "closed"] };
    }
  } else {
    // Section "all": Every authorized Customer Care agent sees ALL tickets regardless
    // of account creation date, assigned agent, or resolution status.
    if (status && status !== "all") {
      if (status === "active") {
        query.status = { $in: ["open", "pending"] };
      } else if (status === "closed") {
        query.status = { $in: ["closed", "resolved"] };
      } else {
        query.status = status;
      }
    }
  }

  if (priority && priority !== "all") {
    query.priority = priority;
  }

  if (category && category !== "all") {
    query.category = category;
  }

  if (search && search.trim()) {
    const s = new RegExp(search.trim(), "i");
    const searchConditions = [
      { subject: s },
      { userName: s },
      { userPhone: s },
      { category: s },
      { ticketNumber: s },
    ];
    if (query.$or) {
      query.$and = [
        { $or: query.$or },
        { $or: searchConditions },
      ];
      delete query.$or;
    } else {
      query.$or = searchConditions;
    }
  }

  const p = Math.max(1, Number(page) || 1);
  const l = Math.min(100, Math.max(1, Number(limit) || 20));
  const skip = (p - 1) * l;

  const [
    tickets,
    totalFiltered,
    totalAll,
    totalActive,
    totalClosed,
    unassignedCount,
    myAssignedCount,
    myResolvedCount,
  ] = await Promise.all([
    Ticket.find(query).sort({ createdAt: -1 }).skip(skip).limit(l).lean(),
    Ticket.countDocuments(query),
    Ticket.countDocuments({}),
    Ticket.countDocuments({ status: { $in: ["open", "pending"] } }),
    Ticket.countDocuments({ status: { $in: ["closed", "resolved"] } }),
    Ticket.countDocuments({ "assignedAgent.agentId": null, status: { $in: ["open", "pending"] } }),
    Ticket.countDocuments({ "assignedAgent.agentId": currentUserId, status: { $in: ["open", "pending"] } }),
    isAdmin
      ? Ticket.countDocuments({ status: { $in: ["resolved", "closed"] } })
      : Ticket.countDocuments({ "resolvedBy.userId": currentUserId, status: { $in: ["resolved", "closed"] } }),
  ]);

  res.json({
    success: true,
    tickets,
    pagination: {
      page: p,
      limit: l,
      total: totalFiltered,
      pages: Math.ceil(totalFiltered / l) || 1,
    },
    stats: {
      totalTickets: totalAll,
      activeTickets: totalActive,
      closedTickets: totalClosed,
      awaitingAssignment: unassignedCount,
      unassignedCount,
      myAssignedCount,
      myResolvedCount,
    },
  });
};

// Release / unassign a claimed ticket back to the unassigned queue
export const releaseTicket = async (req, res) => {
  const isAuthorized =
    req.user?.role === "customer_care" ||
    req.user?.role === "customercare" ||
    req.user?.role === "customer" ||
    req.user?.role === "agent" ||
    req.user?.isAdmin ||
    req.user?.isSuperAdmin ||
    req.user?.role === "admin";

  if (!isAuthorized) {
    return res.status(403).json({ error: "Access denied. Support role required to release tickets." });
  }

  try {
    const ticket = await release(req.params.ticketId, req.user);

    const io = req.app.get("io");
    if (io && ticket) {
      const payload = {
        ticketId: ticket._id.toString(),
        releasedBy: req.user.name,
        status: ticket.status,
        ticket,
      };
      io.to(`ticket_${ticket._id}`).emit("ticket_released", payload);
      io.to("customer-care").emit("ticket_released", payload);
      io.to("support-admin").emit("ticket_released", payload);
      io.to(`ticket_${ticket._id}`).emit("agent_assigned", { ...payload, agentId: null, agentName: null });
      io.to("customer-care").emit("agent_assigned", { ...payload, agentId: null, agentName: null });
      io.to("support-admin").emit("agent_assigned", { ...payload, agentId: null, agentName: null });
    }

    res.json({ success: true, ticket });
  } catch (err) {
    const status = err.status || 500;
    res.status(status).json({ error: err.message || "Failed to release ticket" });
  }
};

// Download readable Ticket Report PDF with strict role & resolver authorization
export const downloadTicketReport = async (req, res) => {
  const { ticketId } = req.params;
  const isObjectId = mongoose.Types.ObjectId.isValid(ticketId);
  const filter = isObjectId ? { _id: ticketId } : { ticketNumber: ticketId };

  const ticket = await Ticket.findOne(filter).lean();
  if (!ticket) {
    return res.status(404).json({ error: "Ticket not found" });
  }

  // Only resolved or closed tickets can have downloadable resolution reports
  const isResolvedOrClosed = ["resolved", "closed"].includes(ticket.status);
  if (!isResolvedOrClosed) {
    return res.status(400).json({ error: "Only resolved tickets have downloadable reports." });
  }

  const userIdStr = (req.user?._id || req.user?.id)?.toString();
  const isAdmin = !!(req.user?.isAdmin || req.user?.isSuperAdmin || req.user?.role === "admin" || req.user?.role === "superadmin");
  const isOwner = ticket.userId?.toString() === userIdStr;
  const isResolver = ticket.resolvedBy?.userId?.toString() === userIdStr;

  // Strict Permission Check:
  // - Super Admin can download any resolved ticket.
  // - Ticket creator/owner can download their own ticket report.
  // - Regular Customer Care Agent can ONLY download if they actually resolved the ticket.
  // - Other agents must NOT be able to download even if they know the ticket ID.
  if (!isAdmin && !isOwner && !isResolver) {
    return res.status(403).json({
      error: "Forbidden. You are not authorized to download this ticket report. Only the resolving agent or Super Admin can download it.",
    });
  }

  try {
    let reporter = {};
    if (ticket.userId) {
      reporter = (await User.findById(ticket.userId).select("name email phone").lean()) || {};
    }

    const messages = await Message.find({ ticketId: ticket._id }).sort({ createdAt: 1 }).lean();
    const pdfBuffer = await generateTicketReportPdf(ticket, reporter, messages);

    const filename = `${ticket.ticketNumber || `TKT-${ticket._id}`}.pdf`;

    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    res.setHeader("Content-Length", pdfBuffer.length);
    res.send(pdfBuffer);
  } catch (err) {
    console.error("Failed to generate ticket report PDF:", err);
    res.status(500).json({ error: "Failed to generate ticket report PDF" });
  }
};

// Backwards compatibility alias
export const getCustomerTickets = getCustomerCareTickets;

/**
 * Submit or update rating for a support ticket's assigned agent
 * POST /api/tickets/:ticketId/rate
 */
export const rateTicket = async (req, res) => {
  const { ticketId } = req.params;
  const { score, feedback = "" } = req.body;
  const currentUserId = (req.user?._id || req.user?.id)?.toString();

  const numScore = Number(score);
  if (!numScore || numScore < 1 || numScore > 5 || !Number.isInteger(numScore)) {
    return res.status(400).json({ error: "Rating score must be an integer between 1 and 5" });
  }

  const ticket = await Ticket.findById(ticketId);
  if (!ticket) {
    return res.status(404).json({ error: "Ticket not found" });
  }

  // Authorization: Only ticket owner can rate
  const isOwner = ticket.userId?.toString() === currentUserId;
  const isAdmin = Boolean(req.user?.isAdmin || req.user?.isSuperAdmin);
  if (!isOwner && !isAdmin) {
    return res.status(403).json({ error: "Unauthorized. Only the customer who raised this ticket can submit a rating." });
  }

  if (!ticket.assignedAgent?.agentId) {
    return res.status(400).json({ error: "Cannot rate a ticket without an assigned agent." });
  }

  const agentId = ticket.assignedAgent.agentId;
  const existingRating = ticket.rating;

  ticket.rating = {
    score: numScore,
    feedback: typeof feedback === "string" ? feedback.trim() : "",
    ratedAt: new Date(),
    ratedBy: req.user._id,
    agentId,
  };

  ticket.history.push({
    action: "rated",
    performedBy: {
      userId: req.user._id,
      userName: req.user.name || ticket.userName || "Customer",
      role: req.user.role || "buyer",
    },
    details: `${existingRating ? "Updated" : "Submitted"} rating: ${numScore} stars. Feedback: ${feedback ? `"${feedback.trim()}"` : "None"}`,
    timestamp: new Date(),
  });

  await ticket.save();

  // Real-time broadcast
  const io = req.app.get("io");
  if (io) {
    io.to(`ticket_${ticket._id}`).emit("ticket_rated", {
      ticketId: ticket._id.toString(),
      rating: ticket.rating,
    });
    io.to(`user-${agentId}`).emit("agent_received_rating", {
      ticketId: ticket._id.toString(),
      rating: ticket.rating,
    });
  }

  return res.json({
    success: true,
    message: "Rating saved successfully",
    rating: ticket.rating,
  });
};

/**
 * Get aggregate rating statistics for a customer care agent
 * GET /api/tickets/agent/:agentId/rating-stats
 */
export const getAgentRatingStats = async (req, res) => {
  const { agentId } = req.params;
  if (!agentId || !mongoose.Types.ObjectId.isValid(agentId)) {
    return res.status(400).json({ error: "Invalid agent ID" });
  }

  const agentObjId = new mongoose.Types.ObjectId(agentId);
  const stats = await Ticket.aggregate([
    {
      $match: {
        $or: [
          { "rating.agentId": agentObjId },
          { "assignedAgent.agentId": agentObjId, "rating.score": { $exists: true, $ne: null } },
        ],
        "rating.score": { $gte: 1, $lte: 5 },
      },
    },
    {
      $group: {
        _id: null,
        averageRating: { $avg: "$rating.score" },
        totalRatings: { $sum: 1 },
      },
    },
  ]);

  const averageRating = stats.length > 0 ? Math.round(stats[0].averageRating * 10) / 10 : 0;
  const totalRatings = stats.length > 0 ? stats[0].totalRatings : 0;

  return res.json({
    success: true,
    data: {
      agentId,
      averageRating,
      totalRatings,
    },
  });
};

/**
 * Get comprehensive agent stats (Tickets Resolved + Rating Stats)
 * GET /api/tickets/agent/:agentId/stats
 */
export const getAgentStats = async (req, res) => {
  const { agentId } = req.params;
  if (!agentId || !mongoose.Types.ObjectId.isValid(agentId)) {
    return res.status(400).json({ error: "Invalid agent ID" });
  }

  const agentObjId = new mongoose.Types.ObjectId(agentId);

  const [resolvedCount, ratingAgg] = await Promise.all([
    Ticket.countDocuments({
      "resolvedBy.userId": agentObjId,
      status: { $in: ["resolved", "closed"] },
    }),
    Ticket.aggregate([
      {
        $match: {
          $or: [
            { "rating.agentId": agentObjId },
            { "assignedAgent.agentId": agentObjId, "rating.score": { $exists: true, $ne: null } },
          ],
          "rating.score": { $gte: 1, $lte: 5 },
        },
      },
      {
        $group: {
          _id: null,
          averageRating: { $avg: "$rating.score" },
          totalRatings: { $sum: 1 },
        },
      },
    ]),
  ]);

  const averageRating = ratingAgg.length > 0 ? Math.round(ratingAgg[0].averageRating * 10) / 10 : 0;
  const totalRatings = ratingAgg.length > 0 ? ratingAgg[0].totalRatings : 0;

  return res.json({
    success: true,
    data: {
      agentId,
      ticketsResolved: resolvedCount,
      averageRating,
      totalRatings,
    },
  });
};

