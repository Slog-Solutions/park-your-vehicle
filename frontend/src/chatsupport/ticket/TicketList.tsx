import React from "react";
import { formatDistanceToNow } from "date-fns";
import { useSupport } from "../context/SupportContext";



// ── Types ────────────────────────────────────────────────────────────────────

type TicketStatus =
  | "open"
  | "pending"
  | "resolved"
  | "closed";

type TicketCategory =
  | "payment"
  | "booking"
  | "parking_issue"
  | "account"
  | "general";

interface AssignedAgent {
  agentId?: string;
  agentName?: string;
}

interface Ticket {
  _id: string;
  subject: string;
  status: TicketStatus;
  category: TicketCategory;
  createdAt?: string | Date;
  assignedAgent?: AssignedAgent;
}

interface TicketListProps {
  onOpenTicket: (ticket: Ticket) => void;
}

// ── Constants ────────────────────────────────────────────────────────────────

const statusColors: Record<TicketStatus, string> = {
  open: "bg-emerald-100 text-emerald-700",
  pending: "bg-amber-100 text-amber-700",
  resolved: "bg-sky-100 text-sky-700",
  closed: "bg-surface-100 text-surface-800",
};

const categoryIcons: Record<TicketCategory, string> = {
  payment: "💳",
  booking: "📅",
  parking_issue: "🅿️",
  account: "👤",
  general: "💬",
};

const STATUS_ORDER: Record<TicketStatus, number> = {
  open: 0,
  pending: 1,
  resolved: 2,
  closed: 3,
};

// ── Component ────────────────────────────────────────────────────────────────

const TicketList: React.FC<TicketListProps> = ({
  onOpenTicket,
}) => {
  const { tickets, loading } = useSupport();

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="flex flex-col items-center gap-3">
          <div className="w-8 h-8 border-2 border-brand-600 border-t-transparent rounded-full animate-spin" />

          <p className="text-sm text-surface-800">
            Loading tickets…
          </p>
        </div>
      </div>
    );
  }

  if (!tickets || tickets.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-full gap-3 px-8 text-center">
        <div className="text-5xl">🎫</div>

        <p className="font-semibold text-surface-800">
          No support tickets yet
        </p>

        <p className="text-sm text-surface-800">
          Click "+ New" to create your first support
          request.
        </p>
      </div>
    );
  }

  const sorted = [...tickets].sort(
    (a, b) => STATUS_ORDER[a.status] - STATUS_ORDER[b.status]
  );

  return (
    <div className="overflow-y-auto h-full divide-y divide-surface-100">
      <style>{`
        @keyframes tlPulse { 0%,100% { opacity:1; } 50% { opacity:0.4; } }
      `}</style>
      {sorted.map((ticket: Ticket) => {
        const isOpen    = ticket.status === "open";
        const isPending = ticket.status === "pending";
        const isClosed  = ticket.status === "closed";
        const isActive  = isOpen || isPending;

        const rowBg     = isOpen    ? "#fff5f5"
                        : isPending ? "#fffbeb"
                        : "transparent";
        const leftBorder = isOpen    ? "3px solid #ef4444"
                         : isPending ? "3px solid #f59e0b"
                         : "3px solid transparent";

        return (
          <button
            key={ticket._id}
            onClick={() => onOpenTicket(ticket)}
            className="w-full text-left px-4 py-3 transition-colors group"
            style={{
              background: rowBg,
              borderLeft: leftBorder,
              opacity: isClosed ? 0.72 : 1,
            }}
          >
            <div className="flex items-start gap-3">
              {/* Category Icon */}
              <span className="text-xl flex-shrink-0 mt-0.5">
                {categoryIcons[ticket.category] || "💬"}
              </span>

              {/* Ticket Content */}
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 mb-0.5">
                  <p
                    className="font-medium text-sm truncate transition-colors"
                    style={{ color: isActive ? "#1e293b" : "#64748b" }}
                  >
                    {ticket.subject}
                  </p>
                  {isActive && (
                    <span
                      style={{
                        width: 7, height: 7, borderRadius: "50%", flexShrink: 0,
                        background: isOpen ? "#ef4444" : "#f59e0b",
                        animation: "tlPulse 1.6s ease infinite",
                        display: "inline-block",
                      }}
                    />
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <span
                    className={`text-xs px-2 py-0.5 rounded-full font-medium ${
                      statusColors[ticket.status]
                    }`}
                  >
                    {ticket.status}
                  </span>

                  {ticket.createdAt && (
                    <span className="text-xs text-surface-800">
                      {formatDistanceToNow(
                        new Date(ticket.createdAt),
                        { addSuffix: true }
                      )}
                    </span>
                  )}

                  {isClosed && (
                    <span style={{ fontSize: 10, color: "#94a3b8", fontStyle: "italic" }}>
                      · history
                    </span>
                  )}
                </div>

                {ticket.assignedAgent?.agentName && (
                  <p className="text-xs text-brand-600 mt-0.5">
                    Agent:{" "}
                    {ticket.assignedAgent.agentName}
                  </p>
                )}
              </div>

              {/* Arrow */}
              <svg
                className="w-4 h-4 flex-shrink-0 mt-1 transition-colors"
                style={{ color: isActive ? "#ef4444" : "#cbd5e1" }}
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M9 5l7 7-7 7"
                />
              </svg>
            </div>
          </button>
        );
      })}
    </div>
  );
};

export default TicketList;