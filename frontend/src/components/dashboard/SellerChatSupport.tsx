import React, { useEffect, useRef, useState, useCallback } from "react";
import { io, Socket } from "socket.io-client";
import { ticketApi, chatApi } from "../../chatsupport/services/api";
import type { Ticket, TicketStatus } from "../../chatsupport/services/api";

// ─── Types ────────────────────────────────────────────────────────────────────

interface Message {
  _id: string;
  senderRole: "buyer" | "seller" | "ai" | "agent" | "system";
  senderName?: string;
  senderId?: string;
  message: string;
  createdAt?: string;
}

interface SellerTicket extends Ticket {
  userName?: string;
  userPhone?: string;
  metadata?: Record<string, any>;
}

interface Props {
  provider: { _id?: string; id?: string; name?: string } | null;
  darkMode?: boolean;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

const STATUS_COLOR: Record<string, { bg: string; text: string; dot: string }> = {
  open:     { bg: "#dbeafe", text: "#1d4ed8", dot: "#3b82f6" },
  pending:  { bg: "#fef9c3", text: "#854d0e", dot: "#eab308" },
  resolved: { bg: "#dcfce7", text: "#15803d", dot: "#22c55e" },
  closed:   { bg: "#f1f5f9", text: "#475569", dot: "#94a3b8" },
};

const timeAgo = (dt?: string) => {
  if (!dt) return "";
  const diff = Date.now() - new Date(dt).getTime();
  const m = Math.floor(diff / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
};

const fmtTime = (dt?: string) => {
  if (!dt) return "";
  try {
    return new Date(dt).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" });
  } catch { return ""; }
};

const SendIcon = () => (
  <svg width="16" height="16" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M6 12L3.269 3.126A59.768 59.768 0 0121.485 12 59.77 59.77 0 013.27 20.876L5.999 12zm0 0h7.5" />
  </svg>
);

// ─── Message bubble ───────────────────────────────────────────────────────────

function Bubble({ msg, sellerId }: { msg: Message; sellerId: string }) {
  const isFromSeller =
    msg.senderRole === "agent" ||
    msg.senderRole === "seller" ||
    msg.senderId === sellerId;

  const isSystem = msg.senderRole === "system" || msg.senderRole === "ai";

  if (isSystem) {
    return (
      <div style={{ textAlign: "center", margin: "8px 0" }}>
        <span style={{ display: "inline-block", padding: "4px 12px", borderRadius: 99, fontSize: 11, background: "#f1f5f9", color: "#64748b", fontWeight: 500 }}>
          {msg.senderRole === "ai" ? "🤖 " : "ℹ️ "}{msg.message}
        </span>
      </div>
    );
  }

  // Seller's own message — right-aligned dark bubble
  if (isFromSeller) {
    return (
      <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 3, marginBottom: 10 }}>
        <div style={{
          maxWidth: "72%", padding: "9px 13px",
          borderRadius: "18px 18px 4px 18px",
          background: "linear-gradient(135deg,#1a1a2e,#0f3460)",
          color: "#fff", fontSize: 13, lineHeight: 1.5,
          boxShadow: "0 1px 6px rgba(0,0,0,0.18)",
          whiteSpace: "pre-wrap", wordBreak: "break-word",
        }}>
          {msg.message}
        </div>
        <span style={{ fontSize: 10, color: "#94a3b8" }}>{fmtTime(msg.createdAt)}</span>
      </div>
    );
  }

  // Buyer's message — left-aligned white bubble
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 3, marginBottom: 10 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
        <div style={{ width: 26, height: 26, borderRadius: "50%", background: "#ede9fe", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 12, fontWeight: 700, color: "#7c3aed", flexShrink: 0 }}>
          {(msg.senderName || "B")[0].toUpperCase()}
        </div>
        <span style={{ fontSize: 11, color: "#64748b", fontWeight: 600 }}>{msg.senderName || "Buyer"}</span>
      </div>
      <div style={{
        maxWidth: "72%", marginLeft: 32, padding: "9px 13px",
        borderRadius: "18px 18px 18px 4px",
        background: "#fff", border: "1px solid #e2e8f0",
        color: "#1e293b", fontSize: 13, lineHeight: 1.5,
        boxShadow: "0 1px 4px rgba(0,0,0,0.06)",
        whiteSpace: "pre-wrap", wordBreak: "break-word",
      }}>
        {msg.message}
      </div>
      <span style={{ fontSize: 10, color: "#94a3b8", marginLeft: 32 }}>{fmtTime(msg.createdAt)}</span>
    </div>
  );
}

// ─── Main Component ───────────────────────────────────────────────────────────

export default function SellerChatSupport({ provider, darkMode }: Props) {
  const sellerId   = (provider?._id || provider?.id || "") as string;
  const sellerName = provider?.name || "Seller";

  const [tickets, setTickets]               = useState<SellerTicket[]>([]);
  const [loadingTickets, setLoadingTickets] = useState(true);
  const [filter, setFilter]                 = useState<"all" | "open" | "pending" | "resolved" | "closed">("open");
  const [selectedTicket, setSelectedTicket] = useState<SellerTicket | null>(null);
  const [messages, setMessages]             = useState<Message[]>([]);
  const [loadingMsgs, setLoadingMsgs]       = useState(false);
  const [input, setInput]                   = useState("");
  const [sending, setSending]               = useState(false);
  const [buyerTyping, setBuyerTyping]       = useState(false);
  const [closedIds, setClosedIds]           = useState<Set<string>>(new Set());
  const [showEndConfirm, setShowEndConfirm] = useState(false);
  const [endingTicket, setEndingTicket]     = useState(false);

  const socketRef       = useRef<Socket | null>(null);
  const endRef          = useRef<HTMLDivElement>(null);
  const activeTicketRef = useRef<string | null>(null);
  const typingTimer     = useRef<ReturnType<typeof setTimeout> | null>(null);

  // ── fetch seller ticket list ───────────────────────────────────────────────
  const loadTickets = useCallback(async () => {
    try {
      setLoadingTickets(true);
      const res: any = await ticketApi.sellerQueue();
      setTickets(res?.tickets ?? []);
    } catch {
      setTickets([]);
    } finally {
      setLoadingTickets(false);
    }
  }, []);

  // ── socket setup ───────────────────────────────────────────────────────────
  useEffect(() => {
    if (!sellerId) return;
    const token = localStorage.getItem("token");
    const SOCKET_URL =
      (import.meta as any).env?.VITE_SOCKET_URL ||
      (import.meta as any).env?.VITE_BASE_URL ||
      "http://localhost:5000";

    const sock = io(SOCKET_URL, {
      transports: ["websocket", "polling"],
      withCredentials: true,
      auth: {
        userId: sellerId,
        name: sellerName,
        role: "seller",         // backend chat.service.js skips AI for "seller" role
        token: token || "",
      },
      reconnectionAttempts: 5,
      reconnectionDelay: 2000,
    });
    socketRef.current = sock;

    sock.on("connect", () => {
      // Join seller notification room
      sock.emit("join-seller", sellerId);
      // Re-join active ticket room after reconnect
      if (activeTicketRef.current) {
        sock.emit("join_ticket", { ticketId: activeTicketRef.current });
      }
    });

    // New ticket notification
    sock.on("new_buyer_ticket", () => loadTickets());

    // Real-time new message in the currently open ticket
    sock.on("new_message", ({ message }: { message: Message }) => {
      // Only append if it belongs to the currently open ticket
      if (!activeTicketRef.current) return;
      setMessages(prev => {
        // Deduplicate by _id; also replace optimistic messages (id starts with "opt-")
        const withoutOptimistic = prev.filter(m => !m._id.startsWith("opt-") || m.message !== message.message);
        if (withoutOptimistic.some(m => m._id === message._id)) return withoutOptimistic;
        return [...withoutOptimistic, message];
      });
    });

    // Typing indicator from buyer
    sock.on("typing", ({ isTyping, userId }: any) => {
      if (userId === sellerId) return;
      setBuyerTyping(isTyping);
    });

    // Ticket closed (buyer or system ended it)
    sock.on("ticket_closed", ({ ticketId }: { ticketId: string }) => {
      setClosedIds(prev => new Set(prev).add(ticketId));
      setTickets(prev => prev.map(t => t._id === ticketId ? { ...t, status: "closed" as TicketStatus } : t));
    });

    loadTickets();

    return () => {
      sock.disconnect();
      socketRef.current = null;
    };
  }, [sellerId]);

  // ── auto-scroll ────────────────────────────────────────────────────────────
  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, buyerTyping]);

  // ── open a ticket: load history via REST, then subscribe via socket ────────
  const openTicket = useCallback(async (ticket: SellerTicket) => {
    setSelectedTicket(ticket);
    setMessages([]);
    setBuyerTyping(false);
    setInput("");
    setLoadingMsgs(true);

    const sock = socketRef.current;

    // Leave previous ticket room
    if (activeTicketRef.current && sock) {
      sock.emit("leave_ticket", { ticketId: activeTicketRef.current });
    }
    activeTicketRef.current = ticket._id;

    // Load message history via REST (reliable, no race condition)
    try {
      const res: any = await chatApi.getMessages(ticket._id, { page: 1, limit: 50 });
      setMessages(res?.messages ?? []);
    } catch (err) {
      console.error("[SellerChat] failed to load messages:", err);
    } finally {
      setLoadingMsgs(false);
    }

    // Join socket room for real-time new messages
    if (sock?.connected) {
      sock.emit("join_ticket", { ticketId: ticket._id });
    }
  }, []);

  // ── send message ──────────────────────────────────────────────────────────
  const sendMessage = useCallback(() => {
    const text = input.trim();
    if (!text || sending || !selectedTicket) return;
    setInput("");
    setSending(true);

    // Optimistic UI: show message immediately
    const optimistic: Message = {
      _id: `opt-${Date.now()}`,
      senderRole: "seller",
      senderName: sellerName,
      senderId: sellerId,
      message: text,
      createdAt: new Date().toISOString(),
    };
    setMessages(prev => [...prev, optimistic]);

    if (socketRef.current?.connected) {
      // Socket path: backend saves & broadcasts to both buyer and seller rooms
      socketRef.current.emit("send_message", { ticketId: selectedTicket._id, message: text });
    } else {
      // REST fallback
      chatApi.sendMessage(selectedTicket._id, text).catch(console.error);
    }

    setTimeout(() => setSending(false), 600);
  }, [input, sending, selectedTicket, sellerName, sellerId]);

  // ── end ticket ────────────────────────────────────────────────────────────
  const handleEndTicket = async () => {
    if (!selectedTicket) return;
    setEndingTicket(true);
    try {
      await ticketApi.updateStatus(selectedTicket._id, "closed" as TicketStatus);
      setClosedIds(prev => new Set(prev).add(selectedTicket._id));
      setTickets(prev => prev.map(t => t._id === selectedTicket._id ? { ...t, status: "closed" as TicketStatus } : t));
    } catch { /* non-fatal */ } finally {
      setEndingTicket(false);
      setShowEndConfirm(false);
    }
  };

  // ── typing emission ───────────────────────────────────────────────────────
  const handleInputChange = (v: string) => {
    setInput(v);
    if (!selectedTicket || !socketRef.current?.connected) return;
    socketRef.current.emit("typing", { ticketId: selectedTicket._id, isTyping: true });
    if (typingTimer.current) clearTimeout(typingTimer.current);
    typingTimer.current = setTimeout(() => {
      socketRef.current?.emit("typing", { ticketId: selectedTicket._id, isTyping: false });
    }, 1500);
  };

  // ── derived ───────────────────────────────────────────────────────────────
  const filtered   = tickets.filter(t => filter === "all" || t.status === filter);
  const openCount  = tickets.filter(t => t.status === "open" || t.status === "pending").length;
  const isCurrentClosed = selectedTicket
    ? (closedIds.has(selectedTicket._id) || selectedTicket.status === "closed")
    : false;

  // ── theme tokens ──────────────────────────────────────────────────────────
  const bg          = darkMode ? "#111827" : "#f8fafc";
  const card        = darkMode ? "#1f2937" : "#ffffff";
  const border      = darkMode ? "#374151" : "#e2e8f0";
  const textPrimary = darkMode ? "#f9fafb" : "#0f172a";
  const textMuted   = darkMode ? "#9ca3af" : "#64748b";
  const chatBg      = darkMode ? "#1a2332" : "#f1f5f9";

  // ── render ────────────────────────────────────────────────────────────────
  return (
    <div style={{ display: "flex", height: "calc(100vh - 64px)", background: bg, overflow: "hidden" }}>

      {/* ── Left: Ticket list ───────────────────────────────────────────── */}
      <div style={{ width: 320, minWidth: 280, borderRight: `1px solid ${border}`, display: "flex", flexDirection: "column", background: card, flexShrink: 0 }}>

        {/* Header */}
        <div style={{ padding: "18px 18px 12px", borderBottom: `1px solid ${border}` }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 12 }}>
            <div style={{ flex: 1 }}>
              <h2 style={{ margin: 0, fontSize: 15, fontWeight: 700, color: textPrimary }}>Buyer Queries</h2>
              <p style={{ margin: "2px 0 0", fontSize: 11, color: textMuted }}>
                From your parking spaces
              </p>
            </div>
            {openCount > 0 && (
              <span style={{ background: "#ef4444", color: "#fff", borderRadius: 99, minWidth: 22, height: 22, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 11, fontWeight: 700, padding: "0 6px", animation: "scBadge 2s ease infinite" }}>
                {openCount}
              </span>
            )}
          </div>

          {/* Filter tabs */}
          <div style={{ display: "flex", gap: 4 }}>
            {([
              { key: "open",     label: "Active" },
              { key: "pending",  label: "Pending" },
              { key: "resolved", label: "Resolved" },
              { key: "closed",   label: "History" },
            ] as const).map(({ key, label }) => (
              <button
                key={key}
                onClick={() => setFilter(key)}
                style={{
                  flex: 1, padding: "4px 0", borderRadius: 7, border: "none",
                  fontSize: 10, fontWeight: 700, cursor: "pointer",
                  background: filter === key ? "#1a1a2e" : (darkMode ? "#374151" : "#f1f5f9"),
                  color: filter === key ? "#fff" : textMuted,
                  transition: "all 0.15s",
                }}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Ticket list */}
        <div style={{ flex: 1, overflowY: "auto" }}>
          {loadingTickets ? (
            <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", height: 200, gap: 10 }}>
              <div style={{ width: 22, height: 22, borderRadius: "50%", border: "2.5px solid #e2e8f0", borderTopColor: "#1a1a2e", animation: "scSpin 0.7s linear infinite" }} />
              <span style={{ fontSize: 11, color: textMuted }}>Loading…</span>
            </div>
          ) : filtered.length === 0 ? (
            <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", height: 240, gap: 10, padding: "0 20px", textAlign: "center" }}>
              <div style={{ fontSize: 36 }}>💬</div>
              <p style={{ margin: 0, fontSize: 13, fontWeight: 700, color: textPrimary }}>No buyer tickets yet</p>
              <p style={{ margin: 0, fontSize: 11, color: textMuted, lineHeight: 1.5 }}>
                When buyers raise issues about your parking spaces, they'll appear here.
              </p>
            </div>
          ) : (
            filtered.map(ticket => {
              const sc = STATUS_COLOR[ticket.status] || STATUS_COLOR.closed;
              const isSelected = selectedTicket?._id === ticket._id;
              return (
                <button
                  key={ticket._id}
                  onClick={() => openTicket(ticket)}
                  style={{
                    width: "100%", textAlign: "left", border: "none",
                    borderBottom: `1px solid ${border}`,
                    borderLeft: `3px solid ${isSelected ? "#1d4ed8" : "transparent"}`,
                    background: isSelected ? (darkMode ? "#374151" : "#eff6ff") : "transparent",
                    padding: "12px 16px", cursor: "pointer", transition: "all 0.15s",
                  }}
                >
                  <div style={{ display: "flex", gap: 8, alignItems: "flex-start" }}>
                    {/* Avatar */}
                    <div style={{ width: 32, height: 32, borderRadius: "50%", background: "linear-gradient(135deg,#7c3aed,#4f46e5)", display: "flex", alignItems: "center", justifyContent: "center", color: "#fff", fontWeight: 700, fontSize: 12, flexShrink: 0 }}>
                      {(ticket.userName || "B")[0].toUpperCase()}
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 6 }}>
                        <span style={{ fontSize: 13, fontWeight: 700, color: textPrimary }}>{ticket.userName || "Buyer"}</span>
                        <span style={{ fontSize: 9, color: textMuted, flexShrink: 0 }}>{timeAgo(ticket.createdAt)}</span>
                      </div>
                      <div style={{ fontSize: 11, color: textMuted, marginTop: 1, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                        {ticket.subject}
                      </div>
                      <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 4 }}>
                        <span style={{ width: 6, height: 6, borderRadius: "50%", background: sc.dot, flexShrink: 0, display: "inline-block" }} />
                        <span style={{ fontSize: 10, fontWeight: 700, color: sc.text, textTransform: "uppercase" }}>{ticket.status}</span>
                        {ticket.metadata?.parkingTitle && (
                          <span style={{ fontSize: 10, color: "#3b82f6", marginLeft: 2 }}>· 🅿️ {ticket.metadata.parkingTitle}</span>
                        )}
                      </div>
                    </div>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* ── Right: Chat area ────────────────────────────────────────────── */}
      <div style={{ flex: 1, display: "flex", flexDirection: "column", background: chatBg, minWidth: 0 }}>

        {!selectedTicket ? (
          <div style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 14, padding: "0 40px", textAlign: "center" }}>
            <div style={{ width: 64, height: 64, borderRadius: 20, background: "#ede9fe", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 28 }}>💬</div>
            <div>
              <p style={{ margin: 0, fontSize: 15, fontWeight: 700, color: textPrimary }}>Select a buyer query</p>
              <p style={{ margin: "6px 0 0", fontSize: 12, color: textMuted, lineHeight: 1.5 }}>
                Choose a ticket from the left to start a real-time chat with your buyer.
              </p>
            </div>
          </div>
        ) : (
          <>
            {/* Chat header */}
            <div style={{ padding: "12px 20px", borderBottom: `1px solid ${border}`, background: card, display: "flex", alignItems: "center", gap: 12, flexShrink: 0 }}>
              <div style={{ width: 38, height: 38, borderRadius: "50%", background: "linear-gradient(135deg,#7c3aed,#4f46e5)", display: "flex", alignItems: "center", justifyContent: "center", color: "#fff", fontWeight: 700, fontSize: 14, flexShrink: 0 }}>
                {(selectedTicket.userName || "B")[0].toUpperCase()}
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 14, fontWeight: 700, color: textPrimary }}>{selectedTicket.userName || "Buyer"}</div>
                <div style={{ fontSize: 11, color: textMuted, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                  {selectedTicket.subject}
                  {selectedTicket.metadata?.parkingTitle && (" · P: " + selectedTicket.metadata.parkingTitle)}
                </div>
              </div>
              {(() => {
                const displayStatus = isCurrentClosed ? "closed" : selectedTicket.status;
                const sc = STATUS_COLOR[displayStatus] || STATUS_COLOR.closed;
                return <span style={{ fontSize: 10, fontWeight: 700, padding: "3px 9px", borderRadius: 99, background: sc.bg, color: sc.text, textTransform: "uppercase", flexShrink: 0 }}>{displayStatus}</span>;
              })()}
              {/* End Ticket button */}
              {!isCurrentClosed && (
                <button
                  onClick={() => setShowEndConfirm(true)}
                  style={{ padding: "4px 10px", fontSize: 11, fontWeight: 700, borderRadius: 8, border: "1px solid #fca5a5", background: "#fff1f2", color: "#dc2626", cursor: "pointer", flexShrink: 0 }}
                >
                  End Ticket
                </button>
              )}
            </div>

            {/* End ticket confirmation */}
            {showEndConfirm && (
              <div style={{ margin: "10px 20px 0", background: "#fff1f2", border: "1px solid #fecaca", borderRadius: 12, padding: "12px 16px" }}>
                <p style={{ margin: "0 0 6px", fontSize: 13, fontWeight: 700, color: "#991b1b" }}>Close this ticket?</p>
                <p style={{ margin: "0 0 10px", fontSize: 11, color: "#b91c1c" }}>Buyer will no longer be able to send messages after this.</p>
                <div style={{ display: "flex", gap: 8 }}>
                  <button onClick={handleEndTicket} disabled={endingTicket} style={{ flex: 1, padding: "7px", borderRadius: 8, border: "none", background: "#dc2626", color: "#fff", fontSize: 12, fontWeight: 700, cursor: endingTicket ? "not-allowed" : "pointer" }}>
                    {endingTicket ? "Closing..." : "Yes, Close Ticket"}
                  </button>
                  <button onClick={() => setShowEndConfirm(false)} style={{ flex: 1, padding: "7px", borderRadius: 8, border: "1px solid #e2e8f0", background: "#fff", color: "#475569", fontSize: 12, fontWeight: 600, cursor: "pointer" }}>
                    Cancel
                  </button>
                </div>
              </div>
            )}

            {/* Messages */}
            <div style={{ flex: 1, overflowY: "auto", padding: "16px 20px" }}>
              {loadingMsgs ? (
                <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", height: "100%", gap: 10 }}>
                  <div style={{ width: 24, height: 24, borderRadius: "50%", border: "2.5px solid #e2e8f0", borderTopColor: "#1a1a2e", animation: "scSpin 0.7s linear infinite" }} />
                  <span style={{ fontSize: 12, color: textMuted }}>Loading messages…</span>
                </div>
              ) : messages.length === 0 ? (
                <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", height: "100%", gap: 8, textAlign: "center", padding: "0 24px" }}>
                  <div style={{ fontSize: 32 }}>👋</div>
                  <p style={{ margin: 0, fontSize: 13, fontWeight: 600, color: textPrimary }}>Start the conversation</p>
                  <p style={{ margin: 0, fontSize: 12, color: textMuted, lineHeight: 1.5 }}>
                    Say hi and let your buyer know you're here to help!
                  </p>
                </div>
              ) : (
                messages.map(msg => <Bubble key={msg._id} msg={msg} sellerId={sellerId} />)
              )}

              {/* Buyer typing indicator */}
              {buyerTyping && (
                <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
                  <div style={{ background: "#fff", border: "1px solid #f1f5f9", borderRadius: "18px 18px 18px 4px", padding: "10px 14px", display: "flex", gap: 4, alignItems: "center" }}>
                    {[0, 160, 320].map(d => (
                      <span key={d} style={{ width: 6, height: 6, borderRadius: "50%", background: "#94a3b8", display: "inline-block", animation: `scDot 0.9s ${d}ms infinite` }} />
                    ))}
                  </div>
                  <span style={{ fontSize: 11, color: textMuted }}>buyer typing…</span>
                </div>
              )}

              <div ref={endRef} />
            </div>

            {/* Input or closed state */}
            {isCurrentClosed ? (
              <div style={{ borderTop: `1px solid ${border}`, background: card, padding: "16px 20px", textAlign: "center" }}>
                <p style={{ margin: 0, fontSize: 13, fontWeight: 700, color: "#64748b" }}>Ticket Closed</p>
                <p style={{ margin: "4px 0 0", fontSize: 11, color: "#94a3b8" }}>No further messages can be sent on this ticket.</p>
              </div>
            ) : (
              <div style={{ borderTop: `1px solid ${border}`, background: card, padding: "12px 16px 14px", flexShrink: 0 }}>
                <div style={{ display: "flex", gap: 10, alignItems: "flex-end" }}>
                  <textarea
                    value={input}
                    onChange={e => handleInputChange(e.target.value)}
                    onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); sendMessage(); } }}
                    placeholder={"Reply to " + (selectedTicket.userName || "buyer") + "..."}
                    rows={1}
                    style={{
                      flex: 1, border: "1.5px solid #e2e8f0", borderRadius: 12,
                      padding: "9px 13px", fontSize: 13, color: "#1e293b",
                      background: "#f8fafc", outline: "none", resize: "none",
                      fontFamily: "inherit", lineHeight: 1.5,
                      minHeight: 40, maxHeight: 96,
                      height: Math.min(96, Math.max(40, (input.match(/\n/g) || []).length * 20 + 40)) + "px",
                    }}
                    onFocus={e  => (e.target.style.borderColor = "#1a1a2e")}
                    onBlur={e   => (e.target.style.borderColor = "#e2e8f0")}
                  />
                  <button
                    onClick={sendMessage}
                    disabled={!input.trim() || sending}
                    style={{
                      width: 40, height: 40, borderRadius: 12, border: "none", flexShrink: 0,
                      background: !input.trim() || sending ? "#e2e8f0" : "linear-gradient(135deg,#1a1a2e,#0f3460)",
                      color: !input.trim() || sending ? "#94a3b8" : "#fff",
                      cursor: !input.trim() || sending ? "not-allowed" : "pointer",
                      display: "flex", alignItems: "center", justifyContent: "center",
                      transition: "all 0.15s",
                    }}
                  >
                    {sending
                      ? <span style={{ width: 14, height: 14, borderRadius: "50%", border: "2px solid #94a3b8", borderTopColor: "#475569", animation: "scSpin 0.7s linear infinite" }} />
                      : <SendIcon />}
                  </button>
                </div>
                <p style={{ textAlign: "center", fontSize: 10, color: textMuted, margin: "6px 0 0" }}>
                  Enter to Send · Shift+Enter New line
                </p>
              </div>
            )}
          </>
        )}
      </div>

      <style>{`
        @keyframes scSpin  { to { transform: rotate(360deg); } }
        @keyframes scDot   { 0%,80%,100% { transform:translateY(0); } 40% { transform:translateY(-5px); } }
        @keyframes scBadge { 0%,100% { transform:scale(1); } 50% { transform:scale(1.18); } }
      `}</style>
    </div>
  );
}
