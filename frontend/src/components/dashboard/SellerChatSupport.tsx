import React, { useEffect, useRef, useState, useCallback } from "react";
import { io, Socket } from "socket.io-client";
import { ticketApi, chatApi } from "../../chatsupport/services/api";
import type { Ticket, TicketStatus } from "../../chatsupport/services/api";
import { useAuth } from "../../context/AuthContext";

// ─── Types ────────────────────────────────────────────────────────────────────

interface Message {
  _id: string;
  ticketId?: string;
  senderId?: string;
  senderRole: "buyer" | "seller" | "ai" | "agent" | "captain" | "system";
  senderName?: string;
  message: string;
  createdAt?: string;
  readBy?: string[];
}

interface SellerTicket extends Ticket {
  userName?: string;
  userPhone?: string;
  userId?: string;
  metadata?: Record<string, any>;
}

interface Props {
  provider: { _id?: string; id?: string; name?: string } | null;
  darkMode?: boolean;
  isAdmin?: boolean;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

const fmtTime = (dt?: string) => {
  if (!dt) return "";
  try { return new Date(dt).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }); }
  catch { return ""; }
};

const fmtListTime = (dt?: string) => {
  if (!dt) return "";
  try {
    const d = new Date(dt), now = new Date();
    if (d.toDateString() === now.toDateString())
      return d.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" });
    return d.toLocaleDateString("en-IN", { day: "2-digit", month: "short" });
  } catch { return ""; }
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
const MsgTick = ({ state = "sent" }: { state?: string }) => {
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

// ─── Message Bubble ───────────────────────────────────────────────────────────

function Bubble({ msg, sellerId, userId, outBg, outText, inBg, inText }: {
  msg: Message; sellerId: string; userId?: string;
  outBg?: string; outText?: string; inBg?: string; inText?: string;
}) {
  const isFromSeller = msg.senderRole === "seller" || msg.senderRole === "agent" || msg.senderId === sellerId;
  const isSystem = msg.senderRole === "system" || msg.senderRole === "ai";

  const sellerTickState = (() => {
    if (!isFromSeller) return null;
    if (String(msg._id).startsWith("opt-")) return "sending";
    const seenByUser = (msg.readBy || []).some(id => String(id) === String(userId));
    return seenByUser ? "seen" : "sent";
  })();

  const userTickState = (() => {
    if (isFromSeller || isSystem) return null;
    if (String(msg._id).startsWith("opt-")) return "sending";
    const seenBySeller = (msg.readBy || []).some(id => String(id) === String(sellerId));
    return seenBySeller ? "seen" : "sent";
  })();

  if (isSystem) {
    return (
      <div style={{ display: "flex", justifyContent: "center", margin: "6px 0" }}>
        <span style={{ background: "#fff3cd", color: "#856404", fontSize: 11, fontWeight: 500, padding: "4px 14px", borderRadius: 8, boxShadow: "0 1px 2px rgba(0,0,0,0.1)" }}>
          {msg.senderRole === "ai" ? "🤖 " : "🔒 "}{msg.message}
        </span>
      </div>
    );
  }

  const bubbleOut = outBg || "#d9fdd3";
  const textOut = outText || "#111b21";
  const bubbleIn = inBg || "#fff";
  const textIn = inText || "#111b21";

  if (isFromSeller) {
    return (
      <div style={{ display: "flex", justifyContent: "flex-end", marginBottom: 4, paddingLeft: 60 }}>
        <div style={{ background: bubbleOut, borderRadius: "12px 2px 12px 12px", padding: "7px 10px 5px", maxWidth: "75%", boxShadow: "0 1px 2px rgba(0,0,0,0.13)" }}>
          <p style={{ margin: 0, fontSize: 14, color: textOut, lineHeight: 1.5, whiteSpace: "pre-wrap", wordBreak: "break-word" }}>{msg.message}</p>
          <div style={{ display: "flex", justifyContent: "flex-end", alignItems: "center", gap: 4, marginTop: 2 }}>
            <span style={{ fontSize: 10, color: "#8696a0" }}>{fmtTime(msg.createdAt)}</span>
            {sellerTickState && <MsgTick state={sellerTickState} />}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div style={{ display: "flex", justifyContent: "flex-start", marginBottom: 4, paddingRight: 60 }}>
      <div style={{ background: bubbleIn, borderRadius: "2px 12px 12px 12px", padding: "7px 10px 5px", maxWidth: "75%", boxShadow: "0 1px 2px rgba(0,0,0,0.13)" }}>
        <p style={{ margin: "0 0 2px", fontSize: 12, fontWeight: 700, color: "#00a884" }}>{msg.senderName || "Buyer"}</p>
        <p style={{ margin: 0, fontSize: 14, color: textIn, lineHeight: 1.5, whiteSpace: "pre-wrap", wordBreak: "break-word" }}>{msg.message}</p>
        <div style={{ display: "flex", justifyContent: "flex-end", alignItems: "center", gap: 4, marginTop: 2 }}>
          <span style={{ fontSize: 10, color: "#8696a0" }}>{fmtTime(msg.createdAt)}</span>
          {userTickState && <MsgTick state={userTickState} />}
        </div>
      </div>
    </div>
  );
}

// ─── Main ─────────────────────────────────────────────────────────────────────

export default function SellerChatSupport({ provider, darkMode, isAdmin }: Props) {
  const { user: authUser } = useAuth();
  const effectiveUser = (provider?._id || provider?.id) ? provider : authUser;
  const sellerId = (effectiveUser?._id || effectiveUser?.id || "") as string;
  const sellerName = provider?.name || authUser?.name || "Support";
  const isSuperAdmin = !!(isAdmin || authUser?.isSuperAdmin || authUser?.isAdmin || provider?.name === "SuperAdmin");

  const [tickets, setTickets] = useState<SellerTicket[]>([]);
  const [loadingTickets, setLoadingTickets] = useState(true);
  const [filter, setFilter] = useState<"open" | "pending" | "resolved" | "closed">("open");
  const [search, setSearch] = useState("");
  const [selectedTicket, setSelectedTicket] = useState<SellerTicket | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [loadingMsgs, setLoadingMsgs] = useState(false);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [buyerTyping, setBuyerTyping] = useState(false);
  const [closedIds, setClosedIds] = useState<Set<string>>(new Set());
  const [showEndConfirm, setShowEndConfirm] = useState(false);
  const [endingTicket, setEndingTicket] = useState(false);
  const [unread, setUnread] = useState<Record<string, number>>({});
  const [lastMsg, setLastMsg] = useState<Record<string, Message>>({});

  const socketRef = useRef<Socket | null>(null);
  const ticketsRef = useRef<SellerTicket[]>([]);
  const endRef = useRef<HTMLDivElement>(null);
  const activeTicketRef = useRef<string | null>(null);
  const typingTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Keep ticketsRef in sync
  useEffect(() => { ticketsRef.current = tickets; }, [tickets]);

  // ── Load tickets ───────────────────────────────────────────────────────────
  const loadTickets = useCallback(async () => {
    try {
      setLoadingTickets(true);
      const res: any = await ticketApi.sellerQueue();
      const list: SellerTicket[] = res?.tickets ?? [];
      setTickets(list);
      // Join all open ticket rooms for unread counter
      const sock = socketRef.current;
      if (sock?.connected) {
        list.forEach(t => {
          if (t.status !== "closed" && t._id !== activeTicketRef.current)
            sock.emit("join_ticket", { ticketId: t._id });
        });
      }
    } catch (err) {
      console.error("[SellerChatSupport] Error loading tickets:", err);
      setTickets([]);
    } finally {
      setLoadingTickets(false);
    }
  }, []);

  // ── Always trigger loadTickets on mount ────────────────────────────────────
  useEffect(() => {
    loadTickets();
  }, [loadTickets]);

  // ── Socket ─────────────────────────────────────────────────────────────────
  useEffect(() => {
    const token = localStorage.getItem("token");
    const SOCKET_URL = (import.meta as any).env?.VITE_SOCKET_URL || (import.meta as any).env?.VITE_BASE_URL || (typeof window !== 'undefined' ? window.location.origin : '');

    const sock = io(SOCKET_URL, {
      transports: ["websocket", "polling"],
      withCredentials: true,
      auth: { userId: sellerId || authUser?._id, name: sellerName, role: isSuperAdmin ? "admin" : "seller", token: token || "" },
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1000,
    });
    socketRef.current = sock;

    sock.on("connect", () => {
      console.log("[SupportSocket] Connected, socket ID:", sock.id);
      const uid = sellerId || authUser?._id;
      if (uid) {
        sock.emit("join-seller", uid);
        sock.emit("join-user", uid);
      }
      if (isSuperAdmin) {
        sock.emit("join-support-admin");
      }
      if (activeTicketRef.current) {
        sock.emit("join_ticket", { ticketId: activeTicketRef.current });
      }
      // Re-join all ticket rooms
      ticketsRef.current.forEach(t => {
        if (t.status !== "closed" && t._id !== activeTicketRef.current)
          sock.emit("join_ticket", { ticketId: t._id });
      });
    });

    sock.on("new_buyer_ticket", () => {
      console.log("[SupportSocket] New ticket notification received");
      loadTickets();
    });

    const getTicketId = (msg: any) => {
      if (!msg) return "";
      const raw = msg.ticketId || msg.ticket;
      if (!raw) return "";
      if (typeof raw === "object") return String(raw._id || raw.id || raw);
      return String(raw);
    };

    sock.on("new_message", ({ message }: { message: Message }) => {
      if (!message) return;
      const tid = getTicketId(message);
      if (tid) setLastMsg(prev => ({ ...prev, [tid]: message }));

      const currentActive = String(activeTicketRef.current || "");
      if (tid && currentActive && tid === currentActive) {
        setMessages(prev => {
          const msgId = typeof message._id === "object" ? String((message._id as any)._id || message._id) : String(message._id);
          const without = prev.filter(m => !String(m._id).startsWith("opt-") || m.message !== message.message);
          if (without.some(m => String(m._id) === msgId)) return without;
          return [...without, message];
        });
      } else if (tid && message.senderRole !== "seller" && message.senderRole !== "agent") {
        setUnread(prev => ({ ...prev, [tid]: (prev[tid] || 0) + 1 }));
      }
    });

    sock.on("typing", ({ isTyping, userId }: any) => {
      if (userId === sellerId) return;
      setBuyerTyping(isTyping);
    });

    sock.on("ticket_status_change", ({ ticketId, status, ticket }: any) => {
      if (!ticketId) return;
      const newStatus = (status || ticket?.status) as TicketStatus;
      if (newStatus === "closed" || newStatus === "resolved") {
        setClosedIds(prev => new Set(prev).add(String(ticketId)));
      }
      setSelectedTicket(prev => (prev && String(prev._id) === String(ticketId) ? { ...prev, status: newStatus } : prev));
      setTickets(prev => prev.map(t => String(t._id) === String(ticketId) ? { ...t, status: newStatus } : t));
    });

    sock.on("ticket_closed", ({ ticketId }: { ticketId: string }) => {
      setClosedIds(prev => new Set(prev).add(ticketId));
      setSelectedTicket(prev => (prev && String(prev._id) === String(ticketId) ? { ...prev, status: "closed" as TicketStatus } : prev));
      setTickets(prev => prev.map(t => String(t._id) === String(ticketId) ? { ...t, status: "closed" as TicketStatus } : t));
    });

    const poll = setInterval(loadTickets, 15000);

    // ── Per-ticket message polling so buyer messages arrive without refresh ──
    let msgPollId: ReturnType<typeof setInterval> | null = null;
    (sock as any)._startMsgPoll = (ticketId: string) => {
      if (msgPollId) clearInterval(msgPollId);
      msgPollId = setInterval(async () => {
        if (!ticketId) return;
        try {
          const res: any = await chatApi.getMessages(ticketId, { page: 1, limit: 50 });
          const incoming: Message[] = res?.messages ?? [];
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

    return () => {
      clearInterval(poll);
      if (msgPollId) clearInterval(msgPollId);
      sock.disconnect();
      socketRef.current = null;
    };
  }, [sellerId, sellerName, isSuperAdmin, loadTickets, authUser?._id]);

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "smooth" }); }, [messages, buyerTyping]);

  // ── Open ticket ────────────────────────────────────────────────────────────
  const openTicket = useCallback(async (ticket: SellerTicket) => {
    setSelectedTicket(ticket);
    setMessages([]);
    setBuyerTyping(false);
    setInput("");
    setLoadingMsgs(true);
    setUnread(prev => ({ ...prev, [ticket._id]: 0 }));

    const sock = socketRef.current;
    activeTicketRef.current = ticket._id;
    if (sock?.connected) {
      sock.emit("join_ticket", { ticketId: ticket._id });
    }
    // Start per-ticket message poll so buyer messages arrive live
    if (sock && typeof (sock as any)._startMsgPoll === "function") {
      (sock as any)._startMsgPoll(ticket._id);
    }

    try {
      const res: any = await chatApi.getMessages(ticket._id, { page: 1, limit: 50 });
      const loaded: Message[] = res?.messages ?? [];

      // Always show the ticket subject as the very first message bubble.
      // The subject is the buyer's issue description — it belongs in the chat,
      // not just in the header subtitle.
      const subjectBubble: Message = {
        _id: `subject-${ticket._id}`,
        senderRole: "buyer",
        senderName: ticket.userName || "Buyer",
        senderId: ticket.userId,
        message: ticket.subject,
        createdAt: ticket.createdAt,
      };
      // Avoid duplicating if the first real message is already the same text
      const alreadyFirst = loaded[0]?.message === ticket.subject;
      setMessages(alreadyFirst ? loaded : [subjectBubble, ...loaded]);

      // Mark read so buyer's ticks turn green
      chatApi.markRead(ticket._id).catch(() => { });
    } catch { setMessages([]); }
    finally { setLoadingMsgs(false); }
  }, []);

  // ── Send ───────────────────────────────────────────────────────────────────
  const sendMessage = useCallback(() => {
    const text = input.trim();
    if (!text || sending || !selectedTicket) return;
    setInput("");
    setSending(true);

    const optId = `opt-${Date.now()}`;
    const optimistic: Message = {
      _id: optId, senderRole: "seller", senderName: sellerName,
      senderId: sellerId, message: text, createdAt: new Date().toISOString(),
    };
    setMessages(prev => [...prev, optimistic]);

    // REST is source of truth — controller broadcasts via socket to all rooms
    chatApi.sendMessage(selectedTicket._id, text).then(res => {
      setMessages(prev => {
        // Remove optimistic placeholder by exact ID
        const withoutOpt = prev.filter(m => String(m._id) !== optId);
        if (!res?.message) return withoutOpt;
        const saved = res.message;
        const msgId = typeof saved._id === "object" ? String((saved._id as any)._id || saved._id) : String(saved._id);
        if (withoutOpt.some(m => String(m._id) === msgId)) return withoutOpt;
        return [...withoutOpt, saved];
      });
    }).catch(err => {
      console.error("[SellerChat] REST send failed:", err);
      setMessages(prev => prev.filter(m => String(m._id) !== optId));
    }).finally(() => setSending(false));
  }, [input, sending, selectedTicket, sellerName, sellerId]);

  // ── End ────────────────────────────────────────────────────────────────────
  const handleEndTicket = async () => {
    if (!selectedTicket) return;
    setEndingTicket(true);
    try {
      await ticketApi.updateStatus(selectedTicket._id, "closed" as TicketStatus);
      setClosedIds(prev => new Set(prev).add(selectedTicket._id));
      setSelectedTicket(prev => (prev ? { ...prev, status: "closed" as TicketStatus } : null));
      setTickets(prev => prev.map(t => t._id === selectedTicket._id ? { ...t, status: "closed" as TicketStatus } : t));
    } catch { } finally { setEndingTicket(false); setShowEndConfirm(false); }
  };

  const handleInputChange = (v: string) => {
    setInput(v);
    if (!selectedTicket || !socketRef.current?.connected) return;
    socketRef.current.emit("typing", { ticketId: selectedTicket._id, isTyping: true });
    if (typingTimer.current) clearTimeout(typingTimer.current);
    typingTimer.current = setTimeout(() => {
      socketRef.current?.emit("typing", { ticketId: selectedTicket._id, isTyping: false });
    }, 1500);
  };

  const [roleTab, setRoleTab] = useState<"all" | "buyer" | "seller">("all");

  const filtered = tickets
    .filter(t => {
      if (roleTab === "buyer") return !t.userRole || t.userRole === "buyer";
      if (roleTab === "seller") return t.userRole === "seller" || t.metadata?.sellerId;
      return true;
    })
    .filter(t => t.status === filter)
    .filter(t => !search || (t.userName || "").toLowerCase().includes(search.toLowerCase()) || (t.subject || "").toLowerCase().includes(search.toLowerCase()));

  const isCurrentClosed = selectedTicket ? (closedIds.has(selectedTicket._id) || selectedTicket.status === "closed") : false;
  const totalUnread = Object.values(unread).reduce((s, n) => s + (n || 0), 0);

  // ── Dark mode theme (WhatsApp dark palette) ───────────────────────────────
  const t = darkMode ? {
    sidebarBg: "#111b21",
    sidebarBorder: "#2a3942",
    searchArea: "#182229",
    searchBox: "#2a3942",
    searchText: "#d1d7db",
    filterBg: "#182229",
    filterActive: "#00a884",
    filterText: "#8696a0",
    listItemBg: "#111b21",
    listActiveB: "#2a3942",
    listDivider: "#2a3942",
    nameColor: "#e9edef",
    mutedColor: "#8696a0",
    chatBg: "#0b141a",
    chatPattern: "none",
    msgInBg: "#202c33",
    msgInText: "#e9edef",
    msgOutBg: "#005c4b",
    msgOutText: "#e9edef",
    dateChip: "#182229",
    dateText: "#8696a0",
    inputArea: "#202c33",
    inputBox: "#2a3942",
    inputText: "#d1d7db",
    closedBar: "#202c33",
    closedText: "#8696a0",
    endConfirmBg: "#202c33",
    emptyBg: "#0b141a",
    emptyText: "#d1d7db",
    emptyMuted: "#8696a0",
    scrollThumb: "#374151",
  } : {
    sidebarBg: "#fff",
    sidebarBorder: "#e9edef",
    searchArea: "#f0f2f5",
    searchBox: "#fff",
    searchText: "#111b21",
    filterBg: "#f0f2f5",
    filterActive: "#075e54",
    filterText: "#667781",
    listItemBg: "#fff",
    listActiveB: "#f0f2f5",
    listDivider: "#f0f2f5",
    nameColor: "#111b21",
    mutedColor: "#8696a0",
    chatBg: "#efeae2",
    chatPattern: "url(\"data:image/svg+xml,%3Csvg width='60' height='60' viewBox='0 0 60 60' xmlns='http://www.w3.org/2000/svg'%3E%3Cg fill='none' fill-rule='evenodd'%3E%3Cg fill='%23d3c9bc' fill-opacity='0.3'%3E%3Cpath d='M36 34v-4h-2v4h-4v2h4v4h2v-4h4v-2h-4zm0-30V0h-2v4h-4v2h4v4h2V6h4V4h-4zM6 34v-4H4v4H0v2h4v4h2v-4h4v-2H6zM6 4V0H4v4H0v2h4v4h2V6h4V4H6z'/%3E%3C/g%3E%3C/g%3E%3C/svg%3E\")",
    msgInBg: "#fff",
    msgInText: "#111b21",
    msgOutBg: "#d9fdd3",
    msgOutText: "#111b21",
    dateChip: "#fff",
    dateText: "#54656f",
    inputArea: "#f0f2f5",
    inputBox: "#fff",
    inputText: "#111b21",
    closedBar: "#f0f2f5",
    closedText: "#8696a0",
    endConfirmBg: "#fff8f0",
    emptyBg: "#f0f2f5",
    emptyText: "#41525d",
    emptyMuted: "#667781",
    scrollThumb: "#ccc",
  };

  // ── Render ────────────────────────────────────────────────────────────────
  return (
    <div style={{ display: "flex", height: "calc(100vh - 64px)", overflow: "hidden" }}>

      {/* ── Left: Chat list ─────────────────────────────────────────────────── */}
      <div style={{ width: 340, minWidth: 280, display: "flex", flexDirection: "column", borderRight: `1px solid ${t.sidebarBorder}`, background: t.sidebarBg, flexShrink: 0 }}>

        {/* Header — always teal (same as WhatsApp dark) */}
        <div style={{ background: "#075e54", padding: "14px 16px", display: "flex", alignItems: "center", gap: 10, flexShrink: 0 }}>
          <div style={{ width: 40, height: 40, borderRadius: "50%", background: "#128c7e", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 16, fontWeight: 800, color: "#fff", flexShrink: 0 }}>
            {av(sellerName)}
          </div>
          <div style={{ flex: 1 }}>
            <p style={{ margin: 0, fontSize: 14, fontWeight: 700, color: "#fff" }}>{sellerName}</p>
            <p style={{ margin: 0, fontSize: 10, color: "rgba(255,255,255,0.7)" }}>Buyer Queries</p>
          </div>
          {totalUnread > 0 && (
            <span style={{ background: "#25d366", color: "#fff", borderRadius: 99, minWidth: 20, height: 20, fontSize: 10, fontWeight: 800, padding: "0 5px", display: "flex", alignItems: "center", justifyContent: "center" }}>
              {totalUnread > 99 ? "99+" : totalUnread}
            </span>
          )}
        </div>

        {/* Search */}
        <div style={{ padding: "8px 12px", background: t.searchArea }}>
          <div style={{ background: t.searchBox, borderRadius: 8, display: "flex", alignItems: "center", gap: 8, padding: "7px 12px" }}>
            <SearchIcon />
            <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search chats"
              style={{ flex: 1, border: "none", outline: "none", fontSize: 13, color: t.searchText, background: "transparent" }} />
          </div>
        </div>

        {/* Buyer vs Seller Category Tabs */}
        <div style={{ display: "flex", padding: "8px 12px 0", gap: 6, background: t.searchArea }}>
          {[
            { key: "all", label: "All Chats" },
            { key: "buyer", label: "🚗 Buyers" },
            { key: "seller", label: "🏠 Sellers" },
          ].map(({ key, label }) => (
            <button
              key={key}
              onClick={() => setRoleTab(key as any)}
              style={{
                flex: 1,
                padding: "6px 0",
                borderRadius: 8,
                border: roleTab === key ? "1.5px solid #075e54" : "1px solid #e2e8f0",
                fontSize: 11,
                fontWeight: 800,
                cursor: "pointer",
                background: roleTab === key ? "#075e54" : t.searchBox,
                color: roleTab === key ? "#fff" : t.filterText,
                transition: "all 0.15s",
              }}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Filter tabs */}
        <div style={{ display: "flex", padding: "8px 12px", gap: 6, background: t.searchArea }}>
          {([
            { key: "open", label: "Active" },
            { key: "pending", label: "Pending" },
            { key: "resolved", label: "Done" },
            { key: "closed", label: "Closed" },
          ] as const).map(({ key, label }) => (
            <button key={key} onClick={() => setFilter(key)} style={{ flex: 1, padding: "5px 0", borderRadius: 20, border: "none", fontSize: 11, fontWeight: 700, cursor: "pointer", background: filter === key ? t.filterActive : t.filterBg, color: filter === key ? "#fff" : t.filterText, transition: "all 0.15s" }}>
              {label}
            </button>
          ))}
        </div>

        {/* List */}
        <div style={{ flex: 1, overflowY: "auto", background: t.sidebarBg }}>
          {loadingTickets ? (
            <div style={{ display: "flex", justifyContent: "center", alignItems: "center", height: 200 }}>
              <div style={{ width: 28, height: 28, border: `3px solid ${t.sidebarBorder}`, borderTopColor: "#075e54", borderRadius: "50%", animation: "scSpin 0.7s linear infinite" }} />
            </div>
          ) : filtered.length === 0 ? (
            <div style={{ textAlign: "center", padding: "40px 24px" }}>
              <div style={{ fontSize: 48, opacity: 0.3 }}>💬</div>
              <p style={{ fontSize: 13, color: t.mutedColor, marginTop: 8 }}>No buyer chats yet</p>
              <p style={{ fontSize: 11, color: t.mutedColor, marginTop: 4, lineHeight: 1.5 }}>When buyers raise issues about your parking spaces, they'll appear here.</p>
            </div>
          ) : filtered.map(ticket => {
            const isActive = selectedTicket?._id === ticket._id;
            const count = unread[ticket._id] || 0;
            const preview = lastMsg[ticket._id];
            const isClosed = closedIds.has(ticket._id) || ticket.status === "closed";
            return (
              <div key={ticket._id} onClick={() => openTicket(ticket)} style={{ display: "flex", alignItems: "center", gap: 12, padding: "12px 16px", cursor: "pointer", background: isActive ? t.listActiveB : t.listItemBg, borderBottom: `1px solid ${t.listDivider}`, transition: "background 0.1s" }}>
                <div style={{ width: 48, height: 48, borderRadius: "50%", background: "linear-gradient(135deg,#128c7e,#075e54)", display: "flex", alignItems: "center", justifyContent: "center", color: "#fff", fontWeight: 800, fontSize: 18, flexShrink: 0 }}>
                  {av(ticket.userName || "B")}
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 3 }}>
                    <span style={{ fontSize: 14, fontWeight: 600, color: t.nameColor, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{ticket.userName || "Buyer"}</span>
                    <span style={{ fontSize: 11, color: count > 0 ? "#25d366" : t.mutedColor, flexShrink: 0, marginLeft: 8, fontWeight: count > 0 ? 700 : 400 }}>
                      {fmtListTime(preview?.createdAt || ticket.createdAt)}
                    </span>
                  </div>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <span style={{ fontSize: 13, color: t.mutedColor, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", flex: 1 }}>
                      {preview ? (preview.senderRole === "seller" ? "You: " : "") + preview.message : ticket.subject}
                    </span>
                    <div style={{ display: "flex", alignItems: "center", gap: 5, marginLeft: 6, flexShrink: 0 }}>
                      {isClosed && <span style={{ fontSize: 9, background: t.searchArea, color: t.mutedColor, padding: "1px 5px", borderRadius: 99, fontWeight: 600 }}>CLOSED</span>}
                      {count > 0 && (
                        <span style={{ background: "#25d366", color: "#fff", borderRadius: "50%", width: 20, height: 20, fontSize: 11, fontWeight: 800, display: "flex", alignItems: "center", justifyContent: "center" }}>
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

      {/* ── Right: Chat ──────────────────────────────────────────────────────── */}
      <div style={{ flex: 1, display: "flex", flexDirection: "column", minWidth: 0 }}>
        {!selectedTicket ? (
          <div style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 16, background: t.emptyBg }}>
            <div style={{ width: 160, height: 160, borderRadius: "50%", background: "rgba(7,94,84,0.06)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 60 }}>💬</div>
            <div style={{ textAlign: "center" }}>
              <p style={{ margin: 0, fontSize: 24, fontWeight: 300, color: t.emptyText }}>Support Inbox</p>
              <p style={{ margin: "8px 0 0", fontSize: 14, color: t.emptyMuted }}>Select a chat to reply to your buyers</p>
            </div>
          </div>
        ) : (
          <>
            {/* Header — subject removed; it now appears as first message bubble */}
            <div style={{ background: "#075e54", padding: "10px 16px", display: "flex", alignItems: "center", gap: 12, flexShrink: 0 }}>
              <div style={{ width: 40, height: 40, borderRadius: "50%", background: "#128c7e", display: "flex", alignItems: "center", justifyContent: "center", color: "#fff", fontWeight: 800, fontSize: 16, flexShrink: 0 }}>
                {av(selectedTicket.userName || "B")}
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <p style={{ margin: 0, fontSize: 15, fontWeight: 600, color: "#fff" }}>{selectedTicket.userName || "Buyer"}</p>
                <p style={{ margin: 0, fontSize: 12, color: "rgba(255,255,255,0.7)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  {buyerTyping
                    ? "typing…"
                    : selectedTicket.metadata?.parkingTitle
                      ? `🅿️ ${selectedTicket.metadata.parkingTitle}`
                      : selectedTicket.category || "Buyer Support"}
                </p>
              </div>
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
              <div style={{ background: t.endConfirmBg, borderBottom: `1px solid ${t.sidebarBorder}`, padding: "10px 16px", display: "flex", alignItems: "center", gap: 10 }}>
                <span style={{ flex: 1, fontSize: 13, color: darkMode ? t.nameColor : "#92400e", fontWeight: 600 }}>Close this chat? Buyer won't be able to reply.</span>
                <button onClick={handleEndTicket} disabled={endingTicket} style={{ padding: "6px 14px", borderRadius: 7, border: "none", background: "#dc2626", color: "#fff", fontSize: 12, fontWeight: 700, cursor: "pointer" }}>
                  {endingTicket ? "Closing…" : "Yes, Close"}
                </button>
                <button onClick={() => setShowEndConfirm(false)} style={{ padding: "6px 14px", borderRadius: 7, border: `1px solid ${t.sidebarBorder}`, background: t.inputBox, color: t.mutedColor, fontSize: 12, cursor: "pointer" }}>
                  Cancel
                </button>
              </div>
            )}

            {/* Messages */}
            <div style={{ flex: 1, overflowY: "auto", padding: "12px 16px", background: t.chatBg, backgroundImage: t.chatPattern }}>
              {loadingMsgs ? (
                <div style={{ display: "flex", justifyContent: "center", alignItems: "center", height: "100%" }}>
                  <div style={{ width: 28, height: 28, border: "3px solid rgba(7,94,84,0.2)", borderTopColor: "#075e54", borderRadius: "50%", animation: "scSpin 0.7s linear infinite" }} />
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
                    const showDate = i === 0 || new Date(msg.createdAt!).toDateString() !== new Date(messages[i - 1]?.createdAt!).toDateString();
                    return (
                      <React.Fragment key={msg._id}>
                        {showDate && (
                          <div style={{ display: "flex", justifyContent: "center", margin: "12px 0 8px" }}>
                            <span style={{ background: t.dateChip, color: t.dateText, fontSize: 11, fontWeight: 600, padding: "4px 12px", borderRadius: 8, boxShadow: "0 1px 2px rgba(0,0,0,0.1)" }}>
                              {new Date(msg.createdAt!).toDateString() === new Date().toDateString() ? "Today" : new Date(msg.createdAt!).toLocaleDateString("en-IN", { day: "2-digit", month: "long", year: "numeric" })}
                            </span>
                          </div>
                        )}
                        <Bubble msg={msg} sellerId={sellerId} userId={selectedTicket.userId}
                          outBg={t.msgOutBg} outText={t.msgOutText}
                          inBg={t.msgInBg} inText={t.msgInText} />
                      </React.Fragment>
                    );
                  })}
                  {buyerTyping && (
                    <div style={{ display: "flex", justifyContent: "flex-start", marginBottom: 8 }}>
                      <div style={{ background: t.msgInBg, borderRadius: "2px 12px 12px 12px", padding: "10px 14px", boxShadow: "0 1px 2px rgba(0,0,0,0.1)", display: "flex", gap: 4 }}>
                        {[0, 150, 300].map(d => <span key={d} style={{ width: 7, height: 7, borderRadius: "50%", background: t.mutedColor, display: "inline-block", animation: `scDot 1.2s ${d}ms infinite` }} />)}
                      </div>
                    </div>
                  )}
                </>
              )}
              <div ref={endRef} />
            </div>

            {/* Input */}
            {isCurrentClosed ? (
              <div style={{ background: t.closedBar, padding: "16px", textAlign: "center", borderTop: `1px solid ${t.sidebarBorder}` }}>
                <p style={{ margin: 0, fontSize: 13, color: t.closedText, fontWeight: 600 }}>🔒 Chat closed · No further messages</p>
              </div>
            ) : (
              <div style={{ background: t.inputArea, padding: "10px 16px", display: "flex", alignItems: "flex-end", gap: 10 }}>
                <div style={{ flex: 1, background: t.inputBox, borderRadius: 24, padding: "10px 18px", boxShadow: "0 1px 3px rgba(0,0,0,0.1)" }}>
                  <textarea
                    value={input}
                    onChange={e => handleInputChange(e.target.value)}
                    onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); sendMessage(); } }}
                    placeholder={`Reply to ${selectedTicket.userName || "buyer"}…`}
                    rows={1}
                    style={{ width: "100%", border: "none", outline: "none", resize: "none", fontSize: 14, color: t.inputText, fontFamily: "inherit", lineHeight: 1.5, minHeight: 22, maxHeight: 100, background: "transparent", height: Math.min(100, Math.max(22, (input.match(/\n/g) || []).length * 22 + 22)) + "px" }}
                  />
                </div>
                <button onClick={sendMessage} disabled={!input.trim() || sending} style={{ width: 48, height: 48, borderRadius: "50%", border: "none", flexShrink: 0, background: !input.trim() || sending ? t.mutedColor : "#075e54", color: "#fff", cursor: !input.trim() || sending ? "not-allowed" : "pointer", display: "flex", alignItems: "center", justifyContent: "center", transition: "background 0.2s", boxShadow: "0 2px 6px rgba(0,0,0,0.2)" }}>
                  {sending ? <span style={{ width: 16, height: 16, border: "2px solid rgba(255,255,255,0.4)", borderTopColor: "#fff", borderRadius: "50%", animation: "scSpin 0.7s linear infinite" }} /> : <SendIcon />}
                </button>
              </div>
            )}
          </>
        )}
      </div>

      <style>{`
        @keyframes scSpin { to { transform: rotate(360deg); } }
        @keyframes scDot  { 0%,60%,100% { transform:translateY(0); } 30% { transform:translateY(-5px); } }
        ::-webkit-scrollbar { width: 5px; }
        ::-webkit-scrollbar-track { background: transparent; }
        ::-webkit-scrollbar-thumb { background: ${t.scrollThumb}; border-radius: 3px; }
      `}</style>
    </div>
  );
}
