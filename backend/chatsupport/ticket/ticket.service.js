import {Ticket} from "../../models/Ticket.js";
import notificationQueue from "../../chatsupport/queues/notification.queue.js";

export const createTicket = async (data) => {
  const ticket = await Ticket.create(data);

  await notificationQueue.add("ticket_created", {
    ticketId: ticket._id.toString(),
    userId: data.userId,
    subject: data.subject,
  });

  return ticket;
};

export const getUserTickets = async (userId, { status, page, limit }) => {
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
  const ticket = await Ticket.findById(ticketId).lean();
  if (!ticket) return null;

  const isOwner = ticket.userId?.toString() === (user._id || user.id)?.toString();
  const isStaff = user.role === "agent" || user.role === "admin" || user.isAdmin;
  if (!isOwner && !isStaff) return null;

  return ticket;
};

export const updateTicketStatus = async (ticketId, status, user) => {
  const validStatuses = ["open", "pending", "resolved", "closed"];
  if (!validStatuses.includes(status)) throw Object.assign(new Error("Invalid status"), { status: 400 });

  const update = { status };
  if (status === "resolved") update.resolvedAt = new Date();

  const ticket = await Ticket.findByIdAndUpdate(ticketId, update, { new: true });
  if (!ticket) throw Object.assign(new Error("Ticket not found"), { status: 404 });

  await notificationQueue.add("ticket_status_changed", {
    ticketId: ticketId.toString(),
    userId: ticket.userId,
    status,
    changedBy: user.name,
  });

  return ticket;
};

export const assignAgent = async (ticketId, { agentId, agentName, agentPhone }) => {
  const ticket = await Ticket.findByIdAndUpdate(
    ticketId,
    {
      "assignedAgent.agentId": agentId,
      "assignedAgent.agentName": agentName,
      "assignedAgent.agentPhone": agentPhone || null,
      "assignedAgent.assignedAt": new Date(),
      status: "pending",
    },
    { new: true }
  );
  if (!ticket) throw Object.assign(new Error("Ticket not found"), { status: 404 });

  await notificationQueue.add("agent_assigned", {
    ticketId: ticketId.toString(),
    userId: ticket.userId,
    agentName,
  });

  return ticket;
};

export const getOpenTickets = async ({ page, limit }) => {
  const skip = (page - 1) * limit;
  const filter = { status: { $in: ["open", "pending"] } };
  const [tickets, total] = await Promise.all([
    Ticket.find(filter).sort({ createdAt: 1 }).skip(skip).limit(limit).lean(),
    Ticket.countDocuments(filter),
  ]);
  return { tickets, pagination: { page, limit, total, pages: Math.ceil(total / limit) } };
};

// Tickets raised by buyers who booked a parking space owned by this seller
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

// Tickets routed to a captain based on their pincode area.
// captainIds can be a string or array (User._id and/or HiredCaptain._id).
export const getCaptainTickets = async (captainIds, { status, page, limit }) => {
  const ids = Array.isArray(captainIds) ? captainIds : [captainIds];
  const filter = {
    $or: [
      { "metadata.captainId":     { $in: ids } },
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
