// Shared ticket access-control helpers used by both the ticket and chat controllers.
// Captains carry isCaptain/isCaptainHired on the User model instead of role:"captain",
// so both must be checked wherever "support staff" is granted access.

export const isSupportStaff = (user) =>
  user?.role === "agent" ||
  user?.role === "admin" ||
  Boolean(user?.isAdmin) ||
  Boolean(user?.isCaptain) ||
  Boolean(user?.isCaptainHired);

// Ticket owner, linked seller, or any support staff (agent/admin/captain) may
// read, message, or manage a ticket. Area-level routing for captains is
// enforced separately when the ticket queue is fetched (getCaptainQueue).
export const canAccessTicket = (ticket, user) => {
  const uid = (user?._id || user?.id)?.toString();
  if (!uid || !ticket) return false;

  const isOwner = ticket.userId?.toString() === uid;
  const isLinkedSeller = ticket.metadata?.sellerId?.toString() === uid;

  return isOwner || isLinkedSeller || isSupportStaff(user);
};
