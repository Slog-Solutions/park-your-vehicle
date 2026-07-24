import React, { useEffect, useRef, useState, useCallback } from "react";
import { api } from "../../../config/api";
import { getSocket } from "../../../config/socket";

// ─── Helpers ──────────────────────────────────────────────────────────────────

const fmtTime = (dt) => {
  if (!dt) return "";
  try { return new Date(dt).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }); }
  catch { return ""; }
};

const fmtListTime = (dt) => {
  if (!dt) return "";
  try {
    const d = new Date(dt), now = new Date();
    if (d.toDateString() === now.toDateString())
      return d.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" });
    return d.toLocaleDateString("en-IN", { day: "2-digit", month: "short" });
  } catch { return ""; }
};

const fmtDate = (dt) => {
  if (!dt) return "—";
  try { return new Date(dt).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }); }
  catch { return "—"; }
};

const av = (name = "?") => (name.trim()[0] || "?").toUpperCase();

// ─── Icons ────────────────────────────────────────────────────────────────────

const SendIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
    <path d="M2.01 21L23 12 2.01 3 2 10l15 2-15 2z" />
  </svg>
);
const SearchIcon = () => (
  <svg width="16" height="16" fill="none" stroke="#8696a0" strokeWidth={2} viewBox="0 0 24 24">
    <circle cx="11" cy="11" r="8" /><path strokeLinecap="round" d="M21 21l-4.35-4.35" />
  </svg>
);
// state: "sending" | "sent" | "seen"
// sending = optimistic (single gray)  sent = saved (double gray)  seen = read (double blue)
const MsgTick = ({ state = "sent" }) => {
  const c = state === "seen" ? "#53bdeb" : "#8696a0";
  if (state === "sending") {
    return (
      <svg width="12" height="9" viewBox="0 0 12 9" fill="none">
        <path d="M1 4.5L4 7.5L11 1" stroke={c} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }
  return (
    <svg width="18" height="9" viewBox="0 0 18 9" fill="none">
      <path d="M1 4.5L4 7.5L11 1" stroke={c} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M7 4.5L10 7.5L17 1" stroke={c} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
};
const PersonIcon = () => (
  <svg width="20" height="20" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
  </svg>
);
const CloseIcon = () => (
  <svg width="20" height="20" fill="none" stroke="currentColor" strokeWidth={2.5} viewBox="0 0 24 24">
    <path strokeLinecap="round" d="M6 18L18 6M6 6l12 12" />
  </svg>
);
const BookingIcon = () => (
  <svg width="16" height="16" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
    <rect x="3" y="4" width="18" height="18" rx="2" /><path strokeLinecap="round" d="M16 2v4M8 2v4M3 10h18" />
  </svg>
);

// ─── Message Bubble (WhatsApp style) ─────────────────────────────────────────

// userId = ticket.userId (the user/buyer on the other side of the chat)
function Bubble({ msg, captainId, userId, buyerName }) {
  const senderIdStr = typeof msg.senderId === "object" ? String(msg.senderId?._id || msg.senderId?.id || msg.senderId || "") : String(msg.senderId || "");
  const captainIdStr = typeof captainId === "object" ? String(captainId?._id || captainId?.id || captainId || "") : String(captainId || "");

  const isFromCaptain = msg.senderRole === "captain" || msg.senderRole === "agent" || (captainIdStr && senderIdStr === captainIdStr);
  const isAI          = msg.senderRole === "ai" || msg.type === "ai";
  const isSystem      = msg.senderRole === "system";
  const isSeller      = msg.senderRole === "seller";

  // Tick state for captain's own messages:
  const tickState = (() => {
    if (!isFromCaptain) return null;
    if (String(msg._id).startsWith("opt-")) return "sending";
    const readBy = msg.readBy || [];
    const seenByUser = readBy.some(id => String(id) === String(userId));
    return seenByUser ? "seen" : "sent";
  })();

  // Tick state for incoming user messages
  const userTickState = (() => {
    if (isFromCaptain || isSystem || isAI) return null;
    if (String(msg._id).startsWith("opt-")) return "sending";
    const readBy = msg.readBy || [];
    const seenByCaptain = readBy.some(id => String(id) === String(captainId));
    return seenByCaptain ? "seen" : "sent";
  })();

  if (isSystem) {
    return (
      <div style={{ display: "flex", justifyContent: "center", margin: "8px 0" }}>
        <span style={{ background: "#fff3cd", color: "#856404", fontSize: 11, fontWeight: 600, padding: "5px 14px", borderRadius: 8, boxShadow: "0 1px 2px rgba(0,0,0,0.08)", textAlign: "center", maxWidth: "85%" }}>
          🔒 {msg.message}
        </span>
      </div>
    );
  }

  if (isAI) {
    return (
      <div style={{ display: "flex", justifyContent: "center", margin: "8px 0" }}>
        <div style={{ background: "#f0fdf4", border: "1px solid #bbf7d0", color: "#166534", borderRadius: 12, padding: "8px 14px", maxWidth: "85%", boxShadow: "0 1px 2px rgba(0,0,0,0.06)" }}>
          <p style={{ margin: "0 0 3px", fontSize: 11, fontWeight: 700, color: "#15803d", display: "flex", alignItems: "center", gap: 4 }}>
            🤖 Parking Support AI
          </p>
          <p style={{ margin: 0, fontSize: 13, lineHeight: 1.5, whiteSpace: "pre-wrap", wordBreak: "break-word", color: "#14532d" }}>{msg.message}</p>
          <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 2 }}>
            <span style={{ fontSize: 10, color: "#15803d", opacity: 0.8 }}>{fmtTime(msg.createdAt)}</span>
          </div>
        </div>
      </div>
    );
  }

  if (isFromCaptain) {
    return (
      <div style={{ display: "flex", justifyContent: "flex-end", marginBottom: 4, paddingLeft: 60 }}>
        <div style={{ background: "#d9fdd3", borderRadius: "12px 2px 12px 12px", padding: "7px 10px 5px", maxWidth: "75%", boxShadow: "0 1px 2px rgba(0,0,0,0.13)" }}>
          <p style={{ margin: 0, fontSize: 14, color: "#111b21", lineHeight: 1.5, whiteSpace: "pre-wrap", wordBreak: "break-word" }}>{msg.message}</p>
          <div style={{ display: "flex", justifyContent: "flex-end", alignItems: "center", gap: 4, marginTop: 2 }}>
            <span style={{ fontSize: 10, color: "#667781" }}>{fmtTime(msg.createdAt)}</span>
            <MsgTick state={tickState} />
          </div>
        </div>
      </div>
    );
  }

  const displayName = msg.senderName && msg.senderName !== "User" ? msg.senderName : (buyerName || "User");
  const roleLabel = isSeller ? "🏠 Seller" : "🚗 Buyer";

  return (
    <div style={{ display: "flex", justifyContent: "flex-start", marginBottom: 4, paddingRight: 60 }}>
      <div style={{ background: "#fff", borderRadius: "2px 12px 12px 12px", padding: "7px 10px 5px", maxWidth: "75%", boxShadow: "0 1px 2px rgba(0,0,0,0.13)" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 2 }}>
          <p style={{ margin: 0, fontSize: 12, fontWeight: 700, color: isSeller ? "#0284c7" : "#00a884" }}>{displayName}</p>
          <span style={{ fontSize: 9, fontWeight: 700, padding: "1px 5px", borderRadius: 4, background: isSeller ? "#e0f2fe" : "#dcfce7", color: isSeller ? "#0369a1" : "#15803d" }}>
            {roleLabel}
          </span>
        </div>
        <p style={{ margin: 0, fontSize: 14, color: "#111b21", lineHeight: 1.5, whiteSpace: "pre-wrap", wordBreak: "break-word" }}>{msg.message}</p>
        <div style={{ display: "flex", justifyContent: "flex-end", alignItems: "center", gap: 4, marginTop: 2 }}>
          <span style={{ fontSize: 10, color: "#667781" }}>{fmtTime(msg.createdAt)}</span>
          {userTickState && <MsgTick state={userTickState} />}
        </div>
      </div>
    </div>
  );
}

// ─── View Profile Panel (buyer only, captain chat only) ───────────────────────

function ViewProfile({ ticket, onClose }) {
  const [booking, setBooking] = useState(null);
  const [loadingBook, setLoadingBook] = useState(false);
  const [tickets, setTickets] = useState([]);

  // Only show for buyers
  const isBuyer = !ticket.userRole || ticket.userRole === "buyer";

  useEffect(() => {
    if (!isBuyer) return;

    // Fetch booking if bookingId is in ticket metadata
    const bookingId = ticket.metadata?.bookingId || ticket.metadata?.supportItemId;
    if (bookingId) {
      setLoadingBook(true);
      api.get(`/api/booking/${bookingId}`)
        .then(res => setBooking(res.data?.booking || res.data || null))
        .catch(() => setBooking(null))
        .finally(() => setLoadingBook(false));
    }

    // Fetch other tickets for this user from the captain's queue
    api.get("/api/tickets/captain/my-tickets")
      .then(res => {
        const all = res.data?.tickets ?? [];
        // Show other tickets by same user (excluding current)
        setTickets(all.filter(t => t._id !== ticket._id && (t.userName === ticket.userName || t.userId === ticket.userId)));
      })
      .catch(() => setTickets([]));
  }, [ticket._id, isBuyer]);

  if (!isBuyer) return null;

  const statusColor = { open: "#22c55e", pending: "#f59e0b", resolved: "#3b82f6", closed: "#94a3b8" };

  return (
    <div style={{ width: 320, flexShrink: 0, height: "100%", background: "#fff", borderLeft: "1px solid #e9edef", display: "flex", flexDirection: "column", overflow: "hidden" }}>

      {/* Header */}
      <div style={{ background: "#075e54", padding: "14px 16px", display: "flex", alignItems: "center", gap: 10, flexShrink: 0 }}>
        <p style={{ margin: 0, flex: 1, fontSize: 16, fontWeight: 700, color: "#fff" }}>User Profile</p>
        <button onClick={onClose} style={{ background: "none", border: "none", color: "rgba(255,255,255,0.8)", cursor: "pointer", padding: 4, display: "flex", alignItems: "center", justifyContent: "center", borderRadius: "50%" }}>
          <CloseIcon />
        </button>
      </div>

      <div style={{ flex: 1, overflowY: "auto" }}>

        {/* Avatar + basic info */}
        <div style={{ background: "linear-gradient(135deg,#075e54,#128c7e)", padding: "28px 20px 24px", textAlign: "center" }}>
          <div style={{ width: 80, height: 80, borderRadius: "50%", background: "rgba(255,255,255,0.2)", border: "3px solid rgba(255,255,255,0.5)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 32, fontWeight: 800, color: "#fff", margin: "0 auto 14px" }}>
            {av(ticket.userName || "U")}
          </div>
          <p style={{ margin: "0 0 4px", fontSize: 20, fontWeight: 700, color: "#fff" }}>{ticket.userName || "User"}</p>
          <span style={{ display: "inline-block", padding: "2px 12px", borderRadius: 99, background: "rgba(255,255,255,0.2)", fontSize: 11, fontWeight: 700, color: "#fff", textTransform: "uppercase", letterSpacing: 1 }}>
            {ticket.userRole || "Buyer"}
          </span>
        </div>

        {/* Contact info */}
        <div style={{ padding: "16px 16px 0" }}>
          <p style={{ margin: "0 0 10px", fontSize: 11, fontWeight: 700, color: "#075e54", textTransform: "uppercase", letterSpacing: 1 }}>Contact Info</p>
          <div style={{ background: "#f8fafc", borderRadius: 12, overflow: "hidden" }}>
            {[
              { label: "Name", value: ticket.userName || "—", icon: "👤" },
              { label: "Phone", value: ticket.userPhone || "—", icon: "📞" },
              { label: "User ID", value: ticket.userId ? `#${String(ticket.userId).slice(-6).toUpperCase()}` : "—", icon: "🔑" },
            ].map(({ label, value, icon }, i) => (
              <div key={label} style={{ display: "flex", alignItems: "center", gap: 12, padding: "10px 14px", borderBottom: i < 2 ? "1px solid #f1f5f9" : "none" }}>
                <span style={{ fontSize: 16, flexShrink: 0 }}>{icon}</span>
                <div>
                  <p style={{ margin: 0, fontSize: 10, color: "#94a3b8", fontWeight: 600 }}>{label}</p>
                  <p style={{ margin: 0, fontSize: 13, color: "#1e293b", fontWeight: 600 }}>{value}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Current ticket */}
        <div style={{ padding: "16px 16px 0" }}>
          <p style={{ margin: "0 0 10px", fontSize: 11, fontWeight: 700, color: "#075e54", textTransform: "uppercase", letterSpacing: 1 }}>Current Ticket</p>
          <div style={{ background: "#f8fafc", borderRadius: 12, padding: "12px 14px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 8, marginBottom: 8 }}>
              <p style={{ margin: 0, fontSize: 13, fontWeight: 700, color: "#1e293b", flex: 1 }}>{ticket.subject}</p>
              <span style={{ flexShrink: 0, fontSize: 10, fontWeight: 700, padding: "2px 8px", borderRadius: 99, background: statusColor[ticket.status] + "20", color: statusColor[ticket.status], textTransform: "uppercase" }}>
                {ticket.status}
              </span>
            </div>
            <div style={{ display: "flex", gap: 12, fontSize: 11, color: "#64748b" }}>
              <span>📂 {ticket.category || "general"}</span>
              <span>📅 {fmtDate(ticket.createdAt)}</span>
            </div>
          </div>
        </div>

        {/* Booking details (if available) */}
        {(loadingBook || booking) && (
          <div style={{ padding: "16px 16px 0" }}>
            <p style={{ margin: "0 0 10px", fontSize: 11, fontWeight: 700, color: "#075e54", textTransform: "uppercase", letterSpacing: 1, display: "flex", alignItems: "center", gap: 6 }}>
              <BookingIcon /> Booking Details
            </p>
            {loadingBook ? (
              <div style={{ display: "flex", justifyContent: "center", padding: "16px 0" }}>
                <div style={{ width: 20, height: 20, border: "2px solid #e2e8f0", borderTopColor: "#075e54", borderRadius: "50%", animation: "waSpin 0.7s linear infinite" }} />
              </div>
            ) : booking && (
              <div style={{ background: "#f8fafc", borderRadius: 12, overflow: "hidden" }}>
                {[
                  { label: "Parking Space", value: booking.parkingSpace?.title || booking.parkingSpaceName || "—", icon: "🅿️" },
                  { label: "Vehicle", value: booking.vehicle?.vehicleNumber || booking.vehicleNumber || "—", icon: "🚗" },
                  { label: "Check-in", value: fmtDate(booking.startTime || booking.checkIn), icon: "📅" },
                  { label: "Check-out", value: fmtDate(booking.endTime || booking.checkOut), icon: "📅" },
                  { label: "Amount", value: booking.totalAmount ? `₹${booking.totalAmount}` : "—", icon: "💰" },
                  { label: "Payment", value: booking.paymentStatus || "—", icon: "💳" },
                  { label: "Status", value: booking.status || "—", icon: "📌" },
                ].filter(({ value }) => value && value !== "—").map(({ label, value, icon }, i, arr) => (
                  <div key={label} style={{ display: "flex", alignItems: "center", gap: 12, padding: "10px 14px", borderBottom: i < arr.length - 1 ? "1px solid #f1f5f9" : "none" }}>
                    <span style={{ fontSize: 15, flexShrink: 0 }}>{icon}</span>
                    <div>
                      <p style={{ margin: 0, fontSize: 10, color: "#94a3b8", fontWeight: 600 }}>{label}</p>
                      <p style={{ margin: 0, fontSize: 13, color: "#1e293b", fontWeight: 600 }}>{value}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Other tickets by same user */}
        {tickets.length > 0 && (
          <div style={{ padding: "16px 16px 0" }}>
            <p style={{ margin: "0 0 10px", fontSize: 11, fontWeight: 700, color: "#075e54", textTransform: "uppercase", letterSpacing: 1 }}>
              Past Tickets ({tickets.length})
            </p>
            <div style={{ background: "#f8fafc", borderRadius: 12, overflow: "hidden" }}>
              {tickets.slice(0, 5).map((t, i) => (
                <div key={t._id} style={{ padding: "10px 14px", borderBottom: i < Math.min(tickets.length, 5) - 1 ? "1px solid #f1f5f9" : "none" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <p style={{ margin: 0, fontSize: 12, fontWeight: 600, color: "#1e293b", flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{t.subject}</p>
                    <span style={{ flexShrink: 0, marginLeft: 8, fontSize: 9, fontWeight: 700, padding: "2px 6px", borderRadius: 99, background: (statusColor[t.status] || "#94a3b8") + "20", color: statusColor[t.status] || "#94a3b8", textTransform: "uppercase" }}>
                      {t.status}
                    </span>
                  </div>
                  <p style={{ margin: "2px 0 0", fontSize: 11, color: "#94a3b8" }}>{fmtDate(t.createdAt)}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        <div style={{ height: 20 }} />
      </div>
    </div>
  );
}

// ─── Main ─────────────────────────────────────────────────────────────────────

export default function ChatSupport() {
  const captain = (() => { try { return JSON.parse(localStorage.getItem("user") || "{}"); } catch { return {}; } })();
  const captainId = captain?._id || captain?.id || "";
  const captainName = captain?.name || "Captain";

  const [tickets, setTickets] = useState([]);
  const [loadingTickets, setLoadingTickets] = useState(true);
  const [filter, setFilter] = useState("open");
  const [roleTab, setRoleTab] = useState("all"); // "all" | "buyer" | "seller"
  const [search, setSearch] = useState("");
  const [selectedTicket, setSelectedTicket] = useState(null);
  const [messages, setMessages] = useState([]);
  const [loadingMsgs, setLoadingMsgs] = useState(false);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [userTyping, setUserTyping] = useState(false);
  const [closedIds, setClosedIds] = useState(new Set());
  const [showEndConfirm, setShowEndConfirm] = useState(false);
  const [endingTicket, setEndingTicket] = useState(false);
  const [socketConnected, setSocketConnected] = useState(false);
  const [unread, setUnread] = useState({});   // { ticketId: count }
  const [lastMsg, setLastMsg] = useState({});   // { ticketId: message }
  const [showProfile, setShowProfile] = useState(false);
  const [aiDisabled, setAiDisabled] = useState(false);

  const socketRef = useRef(null);
  const endRef = useRef(null);
  const activeTicketRef = useRef(null);
  const typingTimer = useRef(null);
  // Keeps a live copy of tickets so socket handlers don't capture stale state
  const ticketsRef = useRef([]);

  // Keep ticketsRef in sync so socket handlers always see the latest list
  useEffect(() => {
    ticketsRef.current = tickets;
  }, [tickets]);

  // ── Load tickets ─────────────────────────────────────────────────────────────
  const loadTickets = useCallback(async () => {
    try {
      setLoadingTickets(true);
      const res = await api.get("/api/tickets/captain/my-tickets");
      const list = res.data?.tickets ?? [];
      setTickets(list);

      // Join every open ticket room so new messages trigger the unread counter
      // even for tickets the captain hasn't clicked on yet.
      const sock = getSocket();
      if (sock?.connected) {
        list.forEach(t => {
          if (t.status !== "closed" && t._id !== activeTicketRef.current) {
            sock.emit("join_ticket", { ticketId: t._id });
          }
        });
      }
    } catch { setTickets([]); }
    finally { setLoadingTickets(false); }
  }, []);

  // ── Socket ────────────────────────────────────────────────────────────────────
  useEffect(() => {
    const sock = getSocket();
    if (!sock) return;
    socketRef.current = sock;

    const onConnect = () => {
      setSocketConnected(true);

      // Re-join active ticket room and reload messages
      if (activeTicketRef.current) {
        sock.emit("join_ticket", { ticketId: activeTicketRef.current });
        api.get(`/api/chat/${activeTicketRef.current}/messages`, { params: { page: 1, limit: 50 } })
          .then(res => {
            const msgs = res.data?.messages ?? [];
            if (!msgs.length) return;
            setMessages(prev => {
              const ids = new Set(prev.filter(m => !String(m._id).startsWith("opt-")).map(m => String(m._id)));
              const fresh = msgs.filter(m => !ids.has(String(m._id)));
              return fresh.length ? msgs : prev;
            });
          }).catch(() => { });
      }

      // Re-join all other open ticket rooms so we keep receiving new messages
      // for unread counter — backend sends no messages payload for rooms we
      // were already in, so this is lightweight.
      ticketsRef.current.forEach(t => {
        if (t.status !== "closed" && t._id !== activeTicketRef.current) {
          sock.emit("join_ticket", { ticketId: t._id });
        }
      });
    };

    const onDisconnect = () => setSocketConnected(false);
    const onConnectError = () => setSocketConnected(false);
    const onNewTicket = () => loadTickets();

    const getTicketId = (msg) => {
      if (!msg) return "";
      const raw = msg.ticketId || msg.ticket;
      if (!raw) return "";
      if (typeof raw === "object") return String(raw._id || raw.id || raw);
      return String(raw);
    };

    const onNewMessage = ({ message }) => {
      if (!message) return;
      const tid = getTicketId(message);
      if (tid) setLastMsg(prev => ({ ...prev, [tid]: message }));

      const currentActive = String(activeTicketRef.current || "");
      if (tid && currentActive && tid === currentActive) {
        setMessages(prev => {
          const msgId = typeof message._id === "object" ? String(message._id._id || message._id) : String(message._id);
          const without = prev.filter(m => !String(m._id).startsWith("opt-") || m.message !== message.message);
          if (without.some(m => String(m._id) === msgId)) return without;
          return [...without, message];
        });
      } else if (tid && message.senderRole !== "captain" && message.senderRole !== "agent") {
        setUnread(prev => ({ ...prev, [tid]: (prev[tid] || 0) + 1 }));
      }
    };

    const onTyping = ({ isTyping, userId }) => {
      if (userId === captainId) return;
      setUserTyping(isTyping);
    };

    const onTicketClosed = ({ ticketId }) => {
      setClosedIds(prev => new Set(prev).add(ticketId));
      setSelectedTicket(prev => (prev && String(prev._id) === String(ticketId) ? { ...prev, status: "closed" } : prev));
      setTickets(prev => prev.map(t => String(t._id) === String(ticketId) ? { ...t, status: "closed" } : t));
    };

    sock.on("connect", onConnect);
    sock.on("disconnect", onDisconnect);
    sock.on("connect_error", onConnectError);
    sock.on("new_user_ticket", onNewTicket);
    sock.on("new_message", onNewMessage);
    sock.on("typing", onTyping);
    sock.on("ticket_closed", onTicketClosed);

    if (sock.connected) {
      setSocketConnected(true);
      if (activeTicketRef.current) sock.emit("join_ticket", { ticketId: activeTicketRef.current });
    }

    loadTickets();
    const poll = setInterval(loadTickets, 10000);

    // ── Per-ticket message polling (3s) so captain sees buyer messages without refresh ──
    let msgPollInterval = null;
    const startMsgPoll = (ticketId) => {
      if (msgPollInterval) clearInterval(msgPollInterval);
      msgPollInterval = setInterval(async () => {
        if (!ticketId) return;
        try {
          const res = await api.get(`/api/chat/${ticketId}/messages`, { params: { page: 1, limit: 50 } });
          const incoming = res.data?.messages ?? [];
          if (!incoming.length) return;
          setMessages(prev => {
            const ids = new Set(prev.filter(m => !String(m._id).startsWith("opt-")).map(m => String(m._id)));
            const fresh = incoming.filter(m => !ids.has(String(m._id)));
            if (!fresh.length) return prev;
            return [...prev.filter(m => !String(m._id).startsWith("opt-")), ...fresh];
          });
        } catch { /* non-fatal */ }
      }, 3000);
    };
    // Expose startMsgPoll on sock so openTicket can call it
    sock._startMsgPoll = startMsgPoll;

    return () => {
      clearInterval(poll);
      if (msgPollInterval) clearInterval(msgPollInterval);
      sock.off("connect", onConnect);
      sock.off("disconnect", onDisconnect);
      sock.off("connect_error", onConnectError);
      sock.off("new_user_ticket", onNewTicket);
      sock.off("new_message", onNewMessage);
      sock.off("typing", onTyping);
      sock.off("ticket_closed", onTicketClosed);
      activeTicketRef.current = null;
      socketRef.current = null;
    };
  }, [captainId]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, userTyping]);

  // Close profile panel when ticket changes
  useEffect(() => { setShowProfile(false); }, [selectedTicket?._id]);

  // ── Open ticket ───────────────────────────────────────────────────────────────
  const openTicket = useCallback(async (ticket) => {
    setSelectedTicket(ticket);
    setAiDisabled(Boolean(ticket.aiDisabled));
    setMessages([]);
    setUserTyping(false);
    setInput("");
    setLoadingMsgs(true);
    setUnread(prev => ({ ...prev, [ticket._id]: 0 }));

    const sock = getSocket();
    activeTicketRef.current = ticket._id;
    if (sock) {
      sock.emit("join_ticket", { ticketId: ticket._id });
      // Start the per-ticket message poll so new messages from buyer arrive without refresh
      if (typeof sock._startMsgPoll === "function") {
        sock._startMsgPoll(ticket._id);
      }
    }

    try {
      // Auto-assign ticket to captain if unassigned
      if (!ticket.assignedAgent?.agentId) {
        api.patch(`/api/tickets/${ticket._id}/assign`, { agentId: captainId, agentName: captainName })
          .then(() => {
            // Reflect the assignment locally so re-opening this ticket before the
            // next poll cycle doesn't fire a redundant assign request.
            const assignedAgent = { agentId: captainId, agentName: captainName, assignedAt: new Date().toISOString() };
            setTickets(prev => prev.map(t => String(t._id) === String(ticket._id) ? { ...t, assignedAgent } : t));
            setSelectedTicket(prev => (prev && String(prev._id) === String(ticket._id)) ? { ...prev, assignedAgent } : prev);
          })
          .catch(() => { });
      }

      const res = await api.get(`/api/chat/${ticket._id}/messages`, { params: { page: 1, limit: 50 } });
      setMessages(res.data?.messages ?? []);
      // Mark all messages as read by captain so user's ticks turn green
      api.patch(`/api/chat/${ticket._id}/read`).catch(() => { });
    } catch { setMessages([]); }
    finally { setLoadingMsgs(false); }
  }, [captainId, captainName]);

  // ── Send ─────────────────────────────────────────────────────────────────────
  const sendMessage = useCallback(() => {
    const text = input.trim();
    if (!text || sending || !selectedTicket) return;
    setInput("");
    setSending(true);

    const optId = `opt-${Date.now()}`;
    setMessages(prev => [...prev, {
      _id: optId, senderRole: "captain", senderName: captainName,
      senderId: captainId, message: text, createdAt: new Date().toISOString(),
    }]);

    // REST is the source of truth — it saves to DB and triggers socket broadcast
    api.post(`/api/chat/${selectedTicket._id}/messages`, { message: text })
      .then(res => {
        const saved = res.data?.message;
        setMessages(prev => {
          // Remove optimistic placeholder by exact ID
          const withoutOpt = prev.filter(m => String(m._id) !== optId);
          if (!saved) return withoutOpt;
          const msgId = typeof saved._id === "object" ? String(saved._id._id || saved._id) : String(saved._id);
          if (withoutOpt.some(m => String(m._id) === msgId)) return withoutOpt;
          return [...withoutOpt, saved];
        });
      })
      .catch(err => {
        console.error("[CaptainChat] REST send failed:", err?.response?.status);
        // Remove failed optimistic placeholder
        setMessages(prev => prev.filter(m => String(m._id) !== optId));
      })
      .finally(() => setSending(false));
  }, [input, sending, selectedTicket, captainName, captainId]);

  const handleToggleAi = async () => {
    if (!selectedTicket) return;
    const next = !aiDisabled;
    setAiDisabled(next);
    setSelectedTicket(prev => prev ? { ...prev, aiDisabled: next } : prev);
    setTickets(prev => prev.map(t => String(t._id) === String(selectedTicket._id) ? { ...t, aiDisabled: next } : t));
    try {
      await api.patch(`/api/chat/${selectedTicket._id}/toggle-ai`, { disable: next });
    } catch (err) {
      console.error("[CaptainChat] Toggle AI error:", err);
    }
  };

  // ── End ticket ────────────────────────────────────────────────────────────────
  const handleEndTicket = async () => {
    if (!selectedTicket) return;
    setEndingTicket(true);
    try {
      await api.patch(`/api/tickets/${selectedTicket._id}/status`, { status: "closed" });
      setClosedIds(prev => new Set(prev).add(selectedTicket._id));
      setSelectedTicket(prev => (prev ? { ...prev, status: "closed" } : null));
      setTickets(prev => prev.map(t => t._id === selectedTicket._id ? { ...t, status: "closed" } : t));
    } catch (err) { console.error("[CaptainChat] End ticket error:", err); } finally { setEndingTicket(false); setShowEndConfirm(false); }
  };

  const handleInputChange = (v) => {
    setInput(v);
    if (!selectedTicket) return;
    const sock = getSocket();
    if (!sock?.connected) return;
    sock.emit("typing", { ticketId: selectedTicket._id, isTyping: true });
    if (typingTimer.current) clearTimeout(typingTimer.current);
    typingTimer.current = setTimeout(() => {
      getSocket()?.emit("typing", { ticketId: selectedTicket._id, isTyping: false });
    }, 1500);
  };

  // A ticket's own owner is a seller only when the ticket itself says so.
  // metadata.sellerId is NOT that signal — it links a BUYER's dispute ticket
  // to the seller they're complaining about, so a buyer ticket with a linked
  // seller must stay in "Buyers", not get bucketed into "Sellers".
  const isSellerOwnedTicket = (t) =>
    t.userRole === "seller" || Boolean(t.metadata?.isSeller);

  const filtered = tickets
    .filter(t => {
      if (roleTab === "buyer") return !isSellerOwnedTicket(t);
      if (roleTab === "seller") return isSellerOwnedTicket(t);
      return true;
    })
    .filter(t => filter === "all" || t.status === filter)
    .filter(t => !search || (t.userName || "").toLowerCase().includes(search.toLowerCase()) || (t.subject || "").toLowerCase().includes(search.toLowerCase()));

  const isCurrentClosed = selectedTicket ? (closedIds.has(selectedTicket._id) || selectedTicket.status === "closed") : false;
  const totalUnread = Object.values(unread).reduce((s, n) => s + (n || 0), 0);
  const isBuyer = selectedTicket ? !isSellerOwnedTicket(selectedTicket) : true;

  // ── Render ────────────────────────────────────────────────────────────────────
  return (
    <div style={{ display: "flex", height: "100vh", background: "#f0f2f5", overflow: "hidden", margin: 0 }}>

      {/* ── Left: chat list ───────────────────────────────────────────────────── */}
      <div style={{ width: 340, minWidth: 280, display: "flex", flexDirection: "column", borderRight: "1px solid #e9edef", background: "#fff", flexShrink: 0 }}>

        {/* Header */}
        <div style={{ background: "#075e54", padding: "14px 16px", display: "flex", alignItems: "center", gap: 10, flexShrink: 0 }}>
          <div style={{ width: 40, height: 40, borderRadius: "50%", background: "#128c7e", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 16, fontWeight: 800, color: "#fff", flexShrink: 0 }}>
            {av(captainName)}
          </div>
          <div style={{ flex: 1 }}>
            <p style={{ margin: 0, fontSize: 14, fontWeight: 700, color: "#fff" }}>{captainName}</p>
            <div style={{ display: "flex", alignItems: "center", gap: 5, marginTop: 2 }}>
              <span style={{ width: 7, height: 7, borderRadius: "50%", background: socketConnected ? "#25d366" : "#fbbf24", flexShrink: 0 }} />
              <span style={{ fontSize: 10, color: "rgba(255,255,255,0.7)" }}>{socketConnected ? "Online" : "Connecting…"}</span>
            </div>
          </div>
          {totalUnread > 0 && (
            <span style={{ background: "#25d366", color: "#fff", borderRadius: 99, minWidth: 20, height: 20, fontSize: 10, fontWeight: 800, padding: "0 5px", display: "flex", alignItems: "center", justifyContent: "center" }}>
              {totalUnread > 99 ? "99+" : totalUnread}
            </span>
          )}
        </div>

        {/* Search */}
        <div style={{ padding: "8px 12px", background: "#f0f2f5" }}>
          <div style={{ background: "#fff", borderRadius: 8, display: "flex", alignItems: "center", gap: 8, padding: "7px 12px" }}>
            <SearchIcon />
            <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search chats"
              style={{ flex: 1, border: "none", outline: "none", fontSize: 13, color: "#111b21", background: "transparent" }} />
          </div>
        </div>

        {/* Buyer vs Seller Category Tabs */}
        <div style={{ display: "flex", padding: "8px 12px 0", gap: 6 }}>
          {[
            { key: "all", label: "All Chats" },
            { key: "buyer", label: "🚗 Buyers" },
            { key: "seller", label: "🏠 Sellers" },
          ].map(({ key, label }) => (
            <button
              key={key}
              onClick={() => setRoleTab(key)}
              style={{
                flex: 1,
                padding: "6px 0",
                borderRadius: 8,
                border: roleTab === key ? "1.5px solid #075e54" : "1px solid #e2e8f0",
                fontSize: 11,
                fontWeight: 800,
                cursor: "pointer",
                background: roleTab === key ? "#e8f5e9" : "#fff",
                color: roleTab === key ? "#075e54" : "#64748b",
                transition: "all 0.15s",
              }}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Filter tabs */}
        <div style={{ display: "flex", padding: "8px 12px", gap: 6 }}>
          {[{ key: "open", label: "Open" }, { key: "pending", label: "Pending" }, { key: "resolved", label: "Done" }, { key: "closed", label: "Closed" }].map(({ key, label }) => (
            <button key={key} onClick={() => setFilter(key)} style={{ flex: 1, padding: "5px 0", borderRadius: 20, border: "none", fontSize: 11, fontWeight: 700, cursor: "pointer", background: filter === key ? "#075e54" : "#f0f2f5", color: filter === key ? "#fff" : "#667781", transition: "all 0.15s" }}>
              {label}
            </button>
          ))}
        </div>

        {/* List */}
        <div style={{ flex: 1, overflowY: "auto" }}>
          {loadingTickets ? (
            <div style={{ display: "flex", justifyContent: "center", alignItems: "center", height: 200 }}>
              <div style={{ width: 28, height: 28, border: "3px solid #e9edef", borderTopColor: "#075e54", borderRadius: "50%", animation: "waSpin 0.7s linear infinite" }} />
            </div>
          ) : filtered.length === 0 ? (
            <div style={{ textAlign: "center", padding: "40px 24px" }}>
              <div style={{ fontSize: 48, opacity: 0.3 }}>💬</div>
              <p style={{ fontSize: 13, color: "#8696a0", marginTop: 8 }}>No chats yet</p>
            </div>
          ) : filtered.map(ticket => {
            const isActive = selectedTicket?._id === ticket._id;
            const count = unread[ticket._id] || 0;
            const preview = lastMsg[ticket._id];
            const isClosed = closedIds.has(ticket._id) || ticket.status === "closed";
            return (
              <div key={ticket._id} onClick={() => openTicket(ticket)} style={{ display: "flex", alignItems: "center", gap: 12, padding: "12px 16px", cursor: "pointer", background: isActive ? "#f0f2f5" : "#fff", borderBottom: "1px solid #f0f2f5", transition: "background 0.1s" }}>
                <div style={{ width: 48, height: 48, borderRadius: "50%", background: "linear-gradient(135deg,#128c7e,#075e54)", display: "flex", alignItems: "center", justifyContent: "center", color: "#fff", fontWeight: 800, fontSize: 18, flexShrink: 0 }}>
                  {av(ticket.userName || "U")}
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 3 }}>
                    <span style={{ fontSize: 14, fontWeight: 600, color: "#111b21", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{ticket.userName || "User"}</span>
                    <span style={{ fontSize: 11, color: count > 0 ? "#25d366" : "#8696a0", flexShrink: 0, marginLeft: 8, fontWeight: count > 0 ? 700 : 400 }}>
                      {fmtListTime(preview?.createdAt || ticket.createdAt)}
                    </span>
                  </div>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <span style={{ fontSize: 13, color: "#8696a0", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", flex: 1 }}>
                      {preview ? (preview.senderRole === "captain" ? "You: " : "") + preview.message : ticket.subject}
                    </span>
                    <div style={{ display: "flex", alignItems: "center", gap: 5, marginLeft: 6, flexShrink: 0 }}>
                      {isClosed && <span style={{ fontSize: 9, background: "#f1f5f9", color: "#94a3b8", padding: "1px 5px", borderRadius: 99, fontWeight: 600 }}>CLOSED</span>}
                      {count > 0 && (
                        <span style={{ background: "#25d366", color: "#fff", borderRadius: "50%", width: 20, height: 20, fontSize: 11, fontWeight: 800, display: "flex", alignItems: "center", justifyContent: "center", animation: "waBadge 1.5s ease infinite" }}>
                          {count > 9 ? "9+" : count}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* ── Middle: Chat area ──────────────────────────────────────────────────── */}
      <div style={{ flex: 1, display: "flex", flexDirection: "column", minWidth: 0 }}>
        {!selectedTicket ? (
          <div style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 16, background: "#f0f2f5" }}>
            <div style={{ width: 180, height: 180, borderRadius: "50%", background: "rgba(7,94,84,0.06)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 72 }}>💬</div>
            <div style={{ textAlign: "center" }}>
              <p style={{ margin: 0, fontSize: 26, fontWeight: 300, color: "#41525d" }}>Captain Panel</p>
              <p style={{ margin: "8px 0 0", fontSize: 14, color: "#667781" }}>Click on a chat to start messaging</p>
            </div>
          </div>
        ) : (
          <>
            {/* Chat header */}
            <div style={{ background: "#075e54", padding: "10px 16px", display: "flex", alignItems: "center", gap: 12, flexShrink: 0 }}>
              <div style={{ width: 40, height: 40, borderRadius: "50%", background: "#128c7e", display: "flex", alignItems: "center", justifyContent: "center", color: "#fff", fontWeight: 800, fontSize: 16, flexShrink: 0 }}>
                {av(selectedTicket.userName || "U")}
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <p style={{ margin: 0, fontSize: 15, fontWeight: 600, color: "#fff" }}>{selectedTicket.userName || "User"}</p>
                <p style={{ margin: 0, fontSize: 12, color: "rgba(255,255,255,0.7)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  {userTyping ? "typing…" : selectedTicket.subject}
                </p>
              </div>

              {/* View Profile button — only for buyers */}
              {isBuyer && (
                <button
                  onClick={() => setShowProfile(p => !p)}
                  title="View User Profile"
                  style={{
                    display: "flex", alignItems: "center", gap: 6, padding: "6px 12px",
                    borderRadius: 20, border: showProfile ? "1.5px solid rgba(255,255,255,0.8)" : "1.5px solid rgba(255,255,255,0.35)",
                    background: showProfile ? "rgba(255,255,255,0.2)" : "transparent",
                    color: "#fff", cursor: "pointer", fontSize: 12, fontWeight: 600, flexShrink: 0,
                    transition: "all 0.2s",
                  }}
                >
                  <PersonIcon />
                  <span style={{ display: "none" }}>Profile</span>
                </button>
              )}

              {!isCurrentClosed && (
                <button
                  onClick={handleToggleAi}
                  title={aiDisabled ? "Click to enable AI bot for this ticket" : "Click to disable AI bot for this ticket"}
                  style={{
                    padding: "5px 12px",
                    fontSize: 12,
                    fontWeight: 700,
                    borderRadius: 8,
                    border: aiDisabled ? "1.5px solid rgba(255,255,255,0.6)" : "1.5px solid #c084fc",
                    background: aiDisabled ? "rgba(255,255,255,0.15)" : "#7e22ce",
                    color: "#fff",
                    cursor: "pointer",
                    flexShrink: 0,
                  }}
                >
                  {aiDisabled ? "🤖 Enable AI" : "🤖 Disable AI"}
                </button>
              )}

              {!isCurrentClosed ? (
                <button onClick={() => setShowEndConfirm(true)} style={{ padding: "5px 12px", fontSize: 12, fontWeight: 700, borderRadius: 8, border: "1.5px solid rgba(255,255,255,0.4)", background: "transparent", color: "#fff", cursor: "pointer", flexShrink: 0 }}>
                  End Chat
                </button>
              ) : (
                <span style={{ fontSize: 11, padding: "3px 10px", borderRadius: 99, background: "rgba(255,255,255,0.2)", color: "#fff", fontWeight: 600 }}>CLOSED</span>
              )}
            </div>

            {/* End confirm */}
            {showEndConfirm && (
              <div style={{ background: "#fff8f0", borderBottom: "1px solid #fed7aa", padding: "10px 16px", display: "flex", alignItems: "center", gap: 10 }}>
                <span style={{ flex: 1, fontSize: 13, color: "#92400e", fontWeight: 600 }}>Close this chat? User won't be able to reply.</span>
                <button onClick={handleEndTicket} disabled={endingTicket} style={{ padding: "6px 14px", borderRadius: 7, border: "none", background: "#dc2626", color: "#fff", fontSize: 12, fontWeight: 700, cursor: "pointer" }}>
                  {endingTicket ? "Closing…" : "Yes, Close"}
                </button>
                <button onClick={() => setShowEndConfirm(false)} style={{ padding: "6px 14px", borderRadius: 7, border: "1px solid #e2e8f0", background: "#fff", color: "#475569", fontSize: 12, cursor: "pointer" }}>
                  Cancel
                </button>
              </div>
            )}

            {/* Messages */}
            <div style={{ flex: 1, overflowY: "auto", padding: "12px 16px", background: "#efeae2", backgroundImage: "url(\"data:image/svg+xml,%3Csvg width='60' height='60' viewBox='0 0 60 60' xmlns='http://www.w3.org/2000/svg'%3E%3Cg fill='none' fill-rule='evenodd'%3E%3Cg fill='%23d3c9bc' fill-opacity='0.3'%3E%3Cpath d='M36 34v-4h-2v4h-4v2h4v4h2v-4h4v-2h-4zm0-30V0h-2v4h-4v2h4v4h2V6h4V4h-4zM6 34v-4H4v4H0v2h4v4h2v-4h4v-2H6zM6 4V0H4v4H0v2h4v4h2V6h4V4H6z'/%3E%3C/g%3E%3C/g%3E%3C/svg%3E\")" }}>
              {loadingMsgs ? (
                <div style={{ display: "flex", justifyContent: "center", alignItems: "center", height: "100%" }}>
                  <div style={{ width: 28, height: 28, border: "3px solid rgba(7,94,84,0.2)", borderTopColor: "#075e54", borderRadius: "50%", animation: "waSpin 0.7s linear infinite" }} />
                </div>
              ) : (
                <>
                  {messages.length === 0 && (
                    <div style={{ display: "flex", justifyContent: "center", marginTop: 20 }}>
                      <span style={{ background: "rgba(11,20,26,0.5)", color: "#fff", fontSize: 12, padding: "6px 16px", borderRadius: 8 }}>
                        No messages yet · Say hello 👋
                      </span>
                    </div>
                  )}
                  {messages.map((msg, i) => {
                    const showDate = i === 0 || new Date(msg.createdAt).toDateString() !== new Date(messages[i - 1]?.createdAt).toDateString();
                    return (
                      <React.Fragment key={msg._id}>
                        {showDate && (
                          <div style={{ display: "flex", justifyContent: "center", margin: "12px 0 8px" }}>
                            <span style={{ background: "#fff", color: "#54656f", fontSize: 11, fontWeight: 600, padding: "4px 12px", borderRadius: 8, boxShadow: "0 1px 2px rgba(0,0,0,0.1)" }}>
                              {new Date(msg.createdAt).toDateString() === new Date().toDateString() ? "Today" : new Date(msg.createdAt).toLocaleDateString("en-IN", { day: "2-digit", month: "long", year: "numeric" })}
                            </span>
                          </div>
                        )}
                        <Bubble msg={msg} captainId={captainId} userId={selectedTicket?.userId} buyerName={selectedTicket?.userName} />
                      </React.Fragment>
                    );
                  })}
                  {userTyping && (
                    <div style={{ display: "flex", justifyContent: "flex-start", marginBottom: 8 }}>
                      <div style={{ background: "#fff", borderRadius: "2px 12px 12px 12px", padding: "10px 14px", boxShadow: "0 1px 2px rgba(0,0,0,0.1)", display: "flex", gap: 4 }}>
                        {[0, 150, 300].map(d => <span key={d} style={{ width: 7, height: 7, borderRadius: "50%", background: "#8696a0", display: "inline-block", animation: `waDot 1.2s ${d}ms infinite` }} />)}
                      </div>
                    </div>
                  )}
                </>
              )}
              <div ref={endRef} />
            </div>

            {/* Input */}
            {isCurrentClosed ? (
              <div style={{ background: "#f0f2f5", padding: "16px", textAlign: "center", borderTop: "1px solid #e9edef" }}>
                <p style={{ margin: 0, fontSize: 13, color: "#8696a0", fontWeight: 600 }}>🔒 Chat closed · No further messages</p>
              </div>
            ) : (
              <div style={{ background: "#f0f2f5", borderTop: "1px solid #e9edef" }}>
                {/* Quick Replies Bar */}
                <div style={{ display: "flex", gap: 6, padding: "8px 16px 2px", overflowX: "auto", whiteSpace: "nowrap" }}>
                  {[
                    "Hello! 👋 How can I assist you today?",
                    "Please share your vehicle or booking ID.",
                    "Your parking spot is verified and confirmed.",
                    "I have updated your request. Anything else?",
                    "Thank you for contacting support! Safe drive! 🚗"
                  ].map((quickText, idx) => (
                    <button
                      key={idx}
                      onClick={() => handleInputChange(quickText)}
                      style={{
                        background: "#fff",
                        border: "1px solid #cbd5e1",
                        borderRadius: 16,
                        padding: "4px 10px",
                        fontSize: 11,
                        fontWeight: 600,
                        color: "#075e54",
                        cursor: "pointer",
                        boxShadow: "0 1px 2px rgba(0,0,0,0.04)",
                        transition: "all 0.15s ease",
                      }}
                      onMouseOver={e => e.currentTarget.style.background = "#e8f5e9"}
                      onMouseOut={e => e.currentTarget.style.background = "#fff"}
                    >
                      ⚡ {quickText}
                    </button>
                  ))}
                </div>

                <div style={{ padding: "8px 16px 10px", display: "flex", alignItems: "flex-end", gap: 10 }}>
                  <div style={{ flex: 1, background: "#fff", borderRadius: 24, padding: "10px 18px", boxShadow: "0 1px 3px rgba(0,0,0,0.1)" }}>
                    <textarea
                      value={input}
                      onChange={e => handleInputChange(e.target.value)}
                      onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); sendMessage(); } }}
                      placeholder="Type a message or pick a quick reply..."
                      rows={1}
                      style={{ width: "100%", border: "none", outline: "none", resize: "none", fontSize: 14, color: "#111b21", fontFamily: "inherit", lineHeight: 1.5, minHeight: 22, maxHeight: 100, background: "transparent", height: Math.min(100, Math.max(22, (input.match(/\n/g) || []).length * 22 + 22)) + "px" }}
                    />
                  </div>
                  <button onClick={sendMessage} disabled={!input.trim() || sending} style={{ width: 48, height: 48, borderRadius: "50%", border: "none", flexShrink: 0, background: !input.trim() || sending ? "#8696a0" : "#075e54", color: "#fff", cursor: !input.trim() || sending ? "not-allowed" : "pointer", display: "flex", alignItems: "center", justifyContent: "center", transition: "background 0.2s", boxShadow: "0 2px 6px rgba(0,0,0,0.2)" }}>
                    {sending
                      ? <span style={{ width: 16, height: 16, border: "2px solid rgba(255,255,255,0.4)", borderTopColor: "#fff", borderRadius: "50%", animation: "waSpin 0.7s linear infinite" }} />
                      : <SendIcon />}
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* ── Right: View Profile Panel (buyer only) ────────────────────────────── */}
      {showProfile && selectedTicket && isBuyer && (
        <ViewProfile ticket={selectedTicket} onClose={() => setShowProfile(false)} />
      )}

      <style>{`
        @keyframes waSpin  { to { transform: rotate(360deg); } }
        @keyframes waDot   { 0%,60%,100% { transform:translateY(0); } 30% { transform:translateY(-5px); } }
        @keyframes waBadge { 0%,100% { transform:scale(1); } 50% { transform:scale(1.25); } }
        ::-webkit-scrollbar { width: 5px; }
        ::-webkit-scrollbar-track { background: transparent; }
        ::-webkit-scrollbar-thumb { background: #ccc; border-radius: 3px; }
      `}</style>
    </div>
  );
}
