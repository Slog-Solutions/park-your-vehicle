import React from "react";
import { formatDistanceToNow } from "date-fns";
import { useSupport } from "@/features/support-chat/context/SupportContext";

type TicketStatus = "open" | "pending" | "resolved" | "closed";

type TicketCategory = "payment" | "booking" | "parking_issue" | "account" | "general";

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
  onOpenAiChat: () => void;
}

const statusColors: Record<TicketStatus, string> = {
  open: "bg-emerald-100 text-emerald-700",
  pending: "bg-amber-100 text-amber-700",
  resolved: "bg-sky-100 text-sky-700",
  closed: "bg-[#F1F5F9] text-slate-600 border border-slate-200",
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

const TicketList: React.FC<TicketListProps> = ({
  onOpenTicket,
  onOpenAiChat,
}) => {
  const { tickets, loading } = useSupport();

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="flex flex-col items-center gap-3">
          <div className="w-8 h-8 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin" />
          <p className="text-xs text-slate-500 font-bold">Loading tickets…</p>
        </div>
      </div>
    );
  }

  const sorted = tickets
    ? [...tickets].sort((a, b) => STATUS_ORDER[a.status] - STATUS_ORDER[b.status])
    : [];

  return (
    <div className="flex flex-col h-full overflow-hidden bg-slate-50">
      {/* 🤖 AI Chat Card */}
      <div className="p-4 bg-gradient-to-r from-indigo-500/10 to-purple-500/10 border-b border-indigo-100/50 flex-shrink-0">
        <div className="flex items-start gap-4">
          <div className="w-12 h-12 rounded-2xl bg-indigo-600 flex items-center justify-center text-white text-2xl shrink-0 shadow-md shadow-indigo-200">
            🤖
          </div>
          <div className="flex-1 min-w-0">
            <h3 className="text-[13px] font-black text-slate-800 tracking-tight">AI Support Assistant</h3>
            <p className="text-[11px] leading-relaxed font-semibold text-slate-500 mt-1">
              Need instant answers? Chat with our AI assistant about Pink Parking, KYC, invoices, passes, maps, and late fees.
            </p>
            <button
              type="button"
              onClick={onOpenAiChat}
              className="mt-2.5 px-4 h-8 bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold text-[10px] uppercase tracking-wider rounded-xl transition active:scale-[0.98] shadow-sm shadow-indigo-150 flex items-center justify-center"
            >
              Start AI Chat
            </button>
          </div>
        </div>
      </div>

      {/* Ticket List or Empty Area */}
      <div className="flex-1 overflow-y-auto bg-white divide-y divide-slate-100">
        <style>{`
          @keyframes tlPulse { 0%,100% { opacity:1; } 50% { opacity:0.4; } }
        `}</style>

        {sorted.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 px-8 text-center gap-3">
            <div className="text-4xl">🎫</div>
            <p className="font-semibold text-slate-700 text-xs">No support tickets yet</p>
            <p className="text-[11px] text-slate-400 font-medium max-w-xs">
              Click &quot;+ New&quot; at the top to submit a request to our live agent support team.
            </p>
          </div>
        ) : (
          sorted.map((ticket: Ticket) => {
            const isOpen = ticket.status === "open";
            const isPending = ticket.status === "pending";
            const isClosed = ticket.status === "closed";
            const isActive = isOpen || isPending;

            const rowBg = isOpen
              ? "rgba(239, 68, 68, 0.02)"
              : isPending
              ? "rgba(245, 158, 11, 0.02)"
              : "transparent";
            const leftBorder = isOpen
              ? "3px solid #ef4444"
              : isPending
              ? "3px solid #f59e0b"
              : "3px solid transparent";

            return (
              <button
                key={ticket._id}
                type="button"
                onClick={() => onOpenTicket(ticket)}
                className="w-full text-left px-4 py-3.5 transition-colors group flex items-start gap-3 border-l-3"
                style={{
                  background: rowBg,
                  borderLeft: leftBorder,
                  opacity: isClosed ? 0.72 : 1,
                }}
              >
                {/* Category Icon */}
                <span className="text-lg flex-shrink-0 mt-0.5">
                  {categoryIcons[ticket.category] || "💬"}
                </span>

                {/* Ticket Content */}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-0.5">
                    <p
                      className="font-bold text-xs truncate transition-colors text-slate-800"
                    >
                      {ticket.subject}
                    </p>
                    {isActive && (
                      <span
                        style={{
                          width: 6,
                          height: 6,
                          borderRadius: "50%",
                          flexShrink: 0,
                          background: isOpen ? "#ef4444" : "#f59e0b",
                          animation: "tlPulse 1.6s ease infinite",
                          display: "inline-block",
                        }}
                      />
                    )}
                  </div>

                  <div className="flex items-center gap-2 mt-1.5">
                    <span
                      className={`text-[9px] px-2 py-0.5 rounded-full font-extrabold uppercase tracking-wide ${
                        statusColors[ticket.status]
                      }`}
                    >
                      {ticket.status}
                    </span>

                    {ticket.createdAt && (
                      <span className="text-[10px] text-slate-400 font-semibold">
                        {formatDistanceToNow(new Date(ticket.createdAt), { addSuffix: true })}
                      </span>
                    )}

                    {isClosed && (
                      <span className="text-[9px] text-slate-400 italic">
                        · archive
                      </span>
                    )}
                  </div>

                  {ticket.assignedAgent?.agentName && (
                    <p className="text-[10px] font-bold text-indigo-600 mt-1">
                      Assigned Agent: {ticket.assignedAgent.agentName}
                    </p>
                  )}
                </div>

                {/* Arrow */}
                <svg
                  className="w-4 h-4 flex-shrink-0 mt-1 transition-colors text-slate-300 group-hover:text-slate-500"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                >
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M9 5l7 7-7 7" />
                </svg>
              </button>
            );
          })
        )}
      </div>
    </div>
  );
};

export default TicketList;