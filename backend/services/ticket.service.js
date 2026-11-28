import mongoose from "mongoose";
import { Ticket, ACTIVE_TICKET_STATUSES } from "../models/Ticket.js";
import notificationQueue from "../jobs/supportNotification.queue.js";

function escapeRegex(string) {
  return string.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function extractTopic(subject, metadata) {
  if (metadata?.topic) return String(metadata.topic).trim();
  if (metadata?.optionId) return String(metadata.optionId).replace(/_/g, " ").trim();
  if (metadata?.selectedOption) return String(metadata.selectedOption).trim();
  if (subject) {
    const s = String(subject).trim();
    if (s.includes(" - ")) {
      return s.split(" - ")[0].trim();
    }
    if (s.toLowerCase().startsWith("issue with ")) {
      return s.slice(11).trim();
    }
    return s;
  }
  return "";
}

export const createTicket = async (data) => {
  // Idempotency safeguard for AI escalation to prevent duplicate tickets on rapid double-clicks
  if (data?.metadata?.escalationKey) {
    const existingTicket = await Ticket.findOne({
      userId: data.userId,
      "metadata.escalationKey": data.metadata.escalationKey,
      createdAt: { $gte: new Date(Date.now() - 5 * 60 * 1000) },
    });
    if (existingTicket) {
      return existingTicket;
    }
  }

  const metadata = data.metadata ? { ...data.metadata } : {};
  const topic = extractTopic(data.subject, metadata);
  const topicKey = topic ? topic.toLowerCase().trim() : null;

  // Extract bookingId if ticket is associated with a booking
  const rawBookingId =
    metadata.bookingId ||
    metadata.booking?._id ||
    metadata.booking?.id ||
    (metadata.supportType === "booking" || metadata.type === "booking" || data.category === "booking"
      ? metadata.supportItemId
      : null);
  const bookingId = rawBookingId ? String(rawBookingId).trim() : null;

  if (topicKey) metadata.topicKey = topicKey;
  if (topic) metadata.topic = metadata.topic || topic;
  if (bookingId) metadata.bookingId = bookingId;

  // ── Rule A: One active ticket per user per topic ─────────────────────────────
  if (topicKey && data.userId) {
    const existingTopicTicket = await Ticket.findOne({
      userId: data.userId,
      status: { $in: ACTIVE_TICKET_STATUSES },
      $or: [
        { "metadata.topicKey": topicKey },
        { "metadata.topic": new RegExp(`^${escapeRegex(topic)}$`, "i") },
        { "metadata.optionId": topicKey.replace(/\s+/g, "_") },
        { subject: new RegExp(`^${escapeRegex(topic)}(\\s*-|$)`, "i") },
      ],
    }).lean();

    if (existingTopicTicket) {
      const err = new Error(
        "You already have an open ticket for this issue. Please check your existing ticket instead of creating another one."
      );
      err.statusCode = 409;
      err.code = "DUPLICATE_ACTIVE_TICKET_TOPIC";
      err.existingTicket = {
        _id: existingTopicTicket._id,
        ticketNumber:
          existingTopicTicket.ticketNumber ||
          `#TKT-${existingTopicTicket._id.toString().slice(-6).toUpperCase()}`,
        subject: existingTopicTicket.subject,
        status: existingTopicTicket.status,
        createdAt: existingTopicTicket.createdAt,
        category: existingTopicTicket.category,
        metadata: existingTopicTicket.metadata,
      };
      throw err;
    }
  }

  // ── Rule B: One active ticket per booking ────────────────────────────────────
  if (bookingId) {
    const existingBookingTicket = await Ticket.findOne({
      status: { $in: ACTIVE_TICKET_STATUSES },
      $or: [
        { "metadata.bookingId": bookingId },
        { "metadata.supportItemId": bookingId },
        { "metadata.booking": bookingId },
      ],
    }).lean();

    if (existingBookingTicket) {
      const err = new Error(
        "This booking already has an active support ticket. Please check your existing ticket instead of creating another one."
      );
      err.statusCode = 409;
      err.code = "DUPLICATE_ACTIVE_TICKET_BOOKING";
      err.existingTicket = {
        _id: existingBookingTicket._id,
        ticketNumber:
          existingBookingTicket.ticketNumber ||
          `#TKT-${existingBookingTicket._id.toString().slice(-6).toUpperCase()}`,
        subject: existingBookingTicket.subject,
        status: existingBookingTicket.status,
        createdAt: existingBookingTicket.createdAt,
        category: existingBookingTicket.category,
        metadata: existingBookingTicket.metadata,
      };
      throw err;
    }
  }

  const initialHistory = [
    {
      action: "created",
      performedBy: {
        userId: data.userId,
        userName: data.userName || "User",
        role: data.userRole || "buyer",
      },
      timestamp: new Date(),
      details: "Ticket raised by reporter",
      fromStatus: null,
      toStatus: data.status || "open",
    },
  ];

  let ticket;
  try {
    ticket = await Ticket.create({
      ...data,
      metadata,
      history: initialHistory,
    });
  } catch (dbErr) {
    // Handle race condition / concurrent duplicate key error (E11000)
    if (dbErr.code === 11000) {
      // Find the conflicting active ticket
      if (bookingId) {
        const conflict = await Ticket.findOne({
          "metadata.bookingId": bookingId,
          status: { $in: ACTIVE_TICKET_STATUSES },
        }).lean();
        if (conflict) {
          const err = new Error(
            "This booking already has an active support ticket. Please check your existing ticket instead of creating another one."
          );
          err.statusCode = 409;
          err.code = "DUPLICATE_ACTIVE_TICKET_BOOKING";
          err.existingTicket = {
            _id: conflict._id,
            ticketNumber:
              conflict.ticketNumber || `#TKT-${conflict._id.toString().slice(-6).toUpperCase()}`,
            subject: conflict.subject,
            status: conflict.status,
            createdAt: conflict.createdAt,
            category: conflict.category,
            metadata: conflict.metadata,
          };
          throw err;
        }
      }

      if (topicKey && data.userId) {
        const conflict = await Ticket.findOne({
          userId: data.userId,
          "metadata.topicKey": topicKey,
          status: { $in: ACTIVE_TICKET_STATUSES },
        }).lean();
        if (conflict) {
          const err = new Error(
            "You already have an open ticket for this issue. Please check your existing ticket instead of creating another one."
          );
          err.statusCode = 409;
          err.code = "DUPLICATE_ACTIVE_TICKET_TOPIC";
          err.existingTicket = {
            _id: conflict._id,
            ticketNumber:
              conflict.ticketNumber || `#TKT-${conflict._id.toString().slice(-6).toUpperCase()}`,
            subject: conflict.subject,
            status: conflict.status,
            createdAt: conflict.createdAt,
            category: conflict.category,
            metadata: conflict.metadata,
          };
          throw err;
        }
      }
    }
    throw dbErr;
  }

  await notificationQueue.add("ticket_created", {
    ticketId: ticket._id.toString(),
    userId: data.userId,
    subject: data.subject,
  });

  return ticket;
};


export const getUserTickets = async (userId, { status, page = 1, limit = 20 }) => {
  const filter = { userId };
  if (status) filter.status = status;

  const skip = (page - 1) * limit;
  const [tickets, total] = await Promise.all([
    Ticket.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
    Ticket.countDocuments(filter),
  ]);

  return { tickets, pagination: { page, limit, total, pages: Math.ceil(total / limit) } };
};

export const getTicketById = async (ticketId, user) => {
  const isObjectId = mongoose.Types.ObjectId.isValid(ticketId);
  const filter = isObjectId ? { _id: ticketId } : { ticketNumber: ticketId };

  const ticket = await Ticket.findOne(filter).lean();
  if (!ticket) return null;

  const userIdStr = (user._id || user.id)?.toString();
  const isAdmin = !!(user.isAdmin || user.isSuperAdmin || user.role === "admin");
  if (isAdmin) return ticket;

  const isOwner = ticket.userId?.toString() === userIdStr;
  if (isOwner) return ticket;

  const isAssignedCaptain =
    ticket.metadata?.captainId === userIdStr || ticket.metadata?.captainHiredId === userIdStr;
  if (isAssignedCaptain) return ticket;

  const isAssignedSeller = ticket.metadata?.sellerId === userIdStr;
  if (isAssignedSeller) return ticket;

  const isCustomerCare =
    user.role === "customer_care" ||
    user.role === "customercare" ||
    user.role === "customer" ||
    user.role === "agent";

  if (isCustomerCare) {
    // 1. Unassigned ticket eligible for claiming
    const isUnassigned = !ticket.assignedAgent?.agentId && ["open", "pending"].includes(ticket.status);
    // 2. Ticket assigned to this agent
    const isMyAssigned = ticket.assignedAgent?.agentId?.toString() === userIdStr;
    // 3. Ticket resolved by this agent (strictly verified by resolvedBy.userId)
    const isMyResolved = ticket.resolvedBy?.userId?.toString() === userIdStr;

    if (isUnassigned || isMyAssigned || isMyResolved) {
      return ticket;
    }
  }

  // Not authorized within user's scope
  return null;
};

export const claimTicket = async (ticketId, user) => {
  const isObjectId = mongoose.Types.ObjectId.isValid(ticketId);
  const filter = isObjectId ? { _id: ticketId } : { ticketNumber: ticketId };

  const agentId = user._id || user.id;
  const agentName = user.name || "Customer Care Agent";
  const agentPhone = user.phone || null;
  const now = new Date();

  // Atomically claim only if currently unassigned and in open/pending status
  const claimFilter = {
    ...filter,
    status: { $in: ["open", "pending"] },
    $or: [
      { "assignedAgent.agentId": null },
      { "assignedAgent.agentId": { $exists: false } },
      { assignedAgent: null },
    ],
  };

  const update = {
    $set: {
      assignedAgent: {
        agentId: agentId,
        agentName: agentName,
        agentPhone: agentPhone,
        assignedAt: now,
        assignmentType: "claimed",
        assignedBy: {
          userId: agentId,
          userName: agentName,
          role: user.role,
        },
      },
      status: "pending",
    },
    $push: {
      history: {
        action: "claimed",
        performedBy: {
          userId: agentId,
          userName: agentName,
          role: user.role,
        },
        timestamp: now,
        details: `Ticket claimed from unassigned queue by ${agentName}`,
        fromStatus: "open",
        toStatus: "pending",
      },
    },
  };

  const ticket = await Ticket.findOneAndUpdate(claimFilter, update, { new: true }).lean();
  if (ticket) {
    await notificationQueue.add("agent_assigned", {
      ticketId: ticket._id.toString(),
      userId: ticket.userId,
      agentName,
    });
    return { success: true, ticket };
  }

  // If atomic match failed, inspect existing ticket to provide accurate error
  const existing = await Ticket.findOne(filter).lean();
  if (!existing) {
    throw Object.assign(new Error("Ticket not found"), { status: 404 });
  }

  if (existing.assignedAgent?.agentId) {
    // Idempotent: If already claimed by THIS SAME AGENT, return success immediately
    if (existing.assignedAgent.agentId.toString() === agentId.toString()) {
      return { success: true, ticket: existing, alreadyClaimedBySelf: true };
    }

    const err = new Error(
      `Ticket has already been claimed by ${existing.assignedAgent.agentName || "another agent"}.`
    );
    err.status = 409;
    err.alreadyClaimed = true;
    err.assignedAgent = existing.assignedAgent;
    throw err;
  }

  const err = new Error("Ticket is not eligible for assignment");
  err.status = 400;
  throw err;
};

export const updateTicketStatus = async (ticketId, { status, resolutionSummary, closingReason }, user) => {
  const validStatuses = ["open", "pending", "resolved", "closed"];
  if (!validStatuses.includes(status)) throw Object.assign(new Error("Invalid status"), { status: 400 });

  const isObjectId = mongoose.Types.ObjectId.isValid(ticketId);
  const filter = isObjectId ? { _id: ticketId } : { ticketNumber: ticketId };

  const existing = await Ticket.findOne(filter);
  if (!existing) throw Object.assign(new Error("Ticket not found"), { status: 404 });

  const userIdStr = (user._id || user.id)?.toString();
  const isAdmin = !!(user.isAdmin || user.isSuperAdmin || user.role === "admin");
  const isAssignedAgent = existing.assignedAgent?.agentId?.toString() === userIdStr;

  // Authorization check for status change:
  // Admin can change to any valid status.
  // Assigned Customer Care agent can resolve their own assigned ticket.
  if (!isAdmin) {
    if (!isAssignedAgent) {
      throw Object.assign(new Error("You can only change status for tickets assigned to you"), {
        status: 403,
      });
    }
    if (status !== "resolved") {
      throw Object.assign(new Error("Customer Care agents can only resolve assigned tickets"), {
        status: 403,
      });
    }
  }

  const prevStatus = existing.status;
  const now = new Date();
  existing.status = status;

  if (status === "resolved") {
    existing.resolvedAt = now;
    existing.resolvedBy = {
      userId: user._id || user.id,
      userName: user.name || "Customer Care Agent",
      role: user.role,
    };
    if (resolutionSummary) {
      existing.resolutionSummary = resolutionSummary;
    }
  }

  if (status === "closed") {
    existing.closedAt = now;
    existing.closedBy = {
      userId: user._id || user.id,
      userName: user.name || "Support Administrator",
      role: user.role,
    };
    if (closingReason || resolutionSummary) {
      existing.resolutionSummary = closingReason || resolutionSummary;
    }
  }

  existing.history.push({
    action: status === "resolved" ? "resolved" : status === "closed" ? "closed" : "status_change",
    performedBy: {
      userId: user._id || user.id,
      userName: user.name || "Staff",
      role: user.role,
    },
    timestamp: now,
    details: resolutionSummary || closingReason || `Status changed from ${prevStatus} to ${status}`,
    fromStatus: prevStatus,
    toStatus: status,
  });

  const saved = await existing.save();

  await notificationQueue.add("ticket_status_changed", {
    ticketId: saved._id.toString(),
    userId: saved.userId,
    status,
    changedBy: user.name,
  });

  return saved;
};

export const assignAgent = async (ticketId, { agentId, agentName, agentPhone, user }) => {
  const isObjectId = mongoose.Types.ObjectId.isValid(ticketId);
  const filter = isObjectId ? { _id: ticketId } : { ticketNumber: ticketId };

  const existing = await Ticket.findOne(filter);
  if (!existing) throw Object.assign(new Error("Ticket not found"), { status: 404 });

  const now = new Date();
  existing.assignedAgent = {
    agentId,
    agentName,
    agentPhone: agentPhone || null,
    assignedAt: now,
    assignmentType: "admin_assigned",
    assignedBy: {
      userId: user?._id || user?.id,
      userName: user?.name || "Administrator",
      role: user?.role || "admin",
    },
  };
  existing.status = "pending";

  existing.history.push({
    action: "assigned",
    performedBy: {
      userId: user?._id || user?.id,
      userName: user?.name || "Administrator",
      role: user?.role || "admin",
    },
    timestamp: now,
    details: `Assigned by admin ${user?.name || "Admin"} to agent ${agentName}`,
    fromStatus: existing.status,
    toStatus: "pending",
  });

  const saved = await existing.save();

  await notificationQueue.add("agent_assigned", {
    ticketId: saved._id.toString(),
    userId: saved.userId,
    agentName,
  });

  return saved;
};

export const getAllTickets = async ({ status, page = 1, limit = 50 }) => {
  const skip = (page - 1) * limit;
  const filter = {};
  if (status) filter.status = status;
  const [tickets, total] = await Promise.all([
    Ticket.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
    Ticket.countDocuments(filter),
  ]);
  return { tickets, pagination: { page, limit, total, pages: Math.ceil(total / limit) } };
};

export const getOpenTickets = getAllTickets;

export const getSellerTickets = async (sellerId, { status, page, limit }) => {
  const filter = { "metadata.sellerId": sellerId };
  if (status) filter.status = status;
  const skip = (page - 1) * limit;
  const [tickets, total] = await Promise.all([
    Ticket.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
    Ticket.countDocuments(filter),
  ]);
  return { tickets, pagination: { page, limit, total, pages: Math.ceil(total / limit) } };
};

export const getCaptainTickets = async (captainIds, { status, page, limit }) => {
  const ids = Array.isArray(captainIds) ? captainIds : [captainIds];
  const filter = {
    $or: [
      { "metadata.captainId": { $in: ids } },
      { "metadata.captainHiredId": { $in: ids } },
    ],
  };
  if (status) filter.status = status;
  const skip = (page - 1) * limit;
  const [tickets, total] = await Promise.all([
    Ticket.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
    Ticket.countDocuments(filter),
  ]);
  return { tickets, pagination: { page, limit, total, pages: Math.ceil(total / limit) } };
};

export const releaseTicket = async (ticketId, user) => {
  const isObjectId = mongoose.Types.ObjectId.isValid(ticketId);
  const filter = isObjectId ? { _id: ticketId } : { ticketNumber: ticketId };

  const existing = await Ticket.findOne(filter);
  if (!existing) throw Object.assign(new Error("Ticket not found"), { status: 404 });

  const userIdStr = (user._id || user.id)?.toString();
  const isAdmin = !!(user.isAdmin || user.isSuperAdmin || user.role === "admin" || user.role === "superadmin");
  const isAssignedAgent = existing.assignedAgent?.agentId?.toString() === userIdStr;

  if (!isAdmin && !isAssignedAgent) {
    throw Object.assign(new Error("Only the assigned agent or an administrator can release this ticket"), {
      status: 403,
    });
  }

  if (existing.status === "closed" || existing.status === "resolved") {
    throw Object.assign(new Error("Cannot release a resolved or closed ticket"), { status: 400 });
  }

  const prevAgentName = existing.assignedAgent?.agentName || "Agent";
  const now = new Date();

  existing.assignedAgent = {
    agentId: null,
    agentName: null,
    agentPhone: null,
    assignedAt: null,
    assignmentType: null,
    assignedBy: null,
  };
  existing.status = "open";

  existing.history.push({
    action: "released",
    performedBy: {
      userId: user._id || user.id,
      userName: user.name || "Customer Care Agent",
      role: user.role,
    },
    timestamp: now,
    details: `Ticket released back to unassigned queue by ${user.name || "Agent"} (was assigned to ${prevAgentName})`,
    fromStatus: "pending",
    toStatus: "open",
  });

  const saved = await existing.save();

  await notificationQueue.add("ticket_status_changed", {
    ticketId: saved._id.toString(),
    userId: saved.userId,
    status: "open",
    changedBy: user.name || "Agent",
  });

  return saved;
};
