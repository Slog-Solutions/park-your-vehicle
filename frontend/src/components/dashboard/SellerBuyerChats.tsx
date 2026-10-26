import React, { useEffect, useRef, useState, useCallback } from "react";
import { io, Socket } from "socket.io-client";
import {
  getMyBookingChats,
  getBookingChatConversation,
  postBookingChatMessage,
  markBookingChatAsRead,
} from "../../bookingchat/services/api";

interface Props {
  provider: { _id?: string; id?: string; name?: string } | null;
  darkMode?: boolean;
}

interface ChatConversation {
  _id: string;
  bookingId: any;
  buyerId: any;
  sellerId: any;
  parkingSpaceId: any;
  lastMessage: string;
  lastMessageAt: string;
  unreadCounts: { buyer: number; seller: number };
}

interface Message {
  _id: string;
  senderRole: "buyer" | "seller" | "system";
  senderName?: string;
  senderId?: string;
  message: string;
  createdAt?: string;
  readBy?: string[];
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

const fmtTime = (dt?: string) => {
  if (!dt) return "";
  try {
    return new Date(dt).toLocaleTimeString("en-IN", {
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return "";
  }
};

const fmtListTime = (dt?: string) => {
  if (!dt) return "";
  try {
    const d = new Date(dt);
    const now = new Date();
    if (d.toDateString() === now.toDateString()) {
      return d.toLocaleTimeString("en-IN", {
        hour: "2-digit",
        minute: "2-digit",
      });
    }
    return d.toLocaleDateString("en-IN", { day: "2-digit", month: "short" });
  } catch {
    return "";
  }
};

const av = (name = "?") => (name.trim()[0] || "?").toUpperCase();

// ─── Icons ────────────────────────────────────────────────────────────────────

const SendIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
    <path d="M2.01 21L23 12 2.01 3 2 10l15 2-15 2z" />
  </svg>
);

const SearchIcon = () => (
  <svg width="15" height="15" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
    <circle cx="11" cy="11" r="8" />
    <path strokeLinecap="round" d="M21 21l-4.35-4.35" />
  </svg>
);

const PhoneIcon = () => (
  <svg width="15" height="15" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" />
  </svg>
);

const InfoIcon = () => (
  <svg width="18" height="18" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
    <circle cx="12" cy="12" r="10" />
    <path strokeLinecap="round" strokeLinejoin="round" d="M12 16v-4m0-4h.01" />
  </svg>
);

const CloseIcon = () => (
  <svg width="18" height="18" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
  </svg>
);

// Read Receipt Double-Ticks Component
const MsgTick = ({ state = "sent" }: { state?: "sending" | "sent" | "seen" }) => {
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

// ─── WhatsApp Bubble Component ────────────────────────────────────────────────

function Bubble({
  msg,
  sellerId,
  buyerId,
}: {
  msg: Message;
  sellerId: string;
  buyerId: string;
}) {
  const isMe = msg.senderRole === "seller" || String(msg.senderId) === String(sellerId);
  const isSystem = msg.senderRole === "system";

  const tickState = (() => {
    if (!isMe) return null;
    if (String(msg._id).startsWith("opt-")) return "sending";
    const readBy = msg.readBy || [];
    const seenByBuyer = readBy.some((id) => String(id) === String(buyerId));
    return seenByBuyer ? "seen" : "sent";
  })();

  if (isSystem) {
    return (
      <div className="flex justify-center my-2">
        <span className="bg-[#fff3cd] text-[#856404] dark:bg-amber-950/80 dark:text-amber-300 text-[11px] font-semibold px-3 py-1 rounded-full shadow-xs border border-amber-200/50">
          🔒 {msg.message}
        </span>
      </div>
    );
  }

  if (isMe) {
    return (
      <div className="flex justify-end mb-2.5 pl-12">
        <div className="bg-[#d9fdd3] dark:bg-[#005c4b] text-gray-900 dark:text-white rounded-2xl rounded-tr-xs px-4 py-2.5 max-w-[78%] shadow-xs border border-emerald-100/40 dark:border-teal-800/40">
          <p className="text-xs leading-relaxed whitespace-pre-wrap font-medium">{msg.message}</p>
          <div className="flex items-center justify-end gap-1.5 mt-1">
            <span className="text-[10px] text-gray-500 dark:text-teal-200/80 font-semibold">{fmtTime(msg.createdAt)}</span>
            {tickState && <MsgTick state={tickState} />}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex justify-start mb-2.5 pr-12">
      <div className="bg-white dark:bg-[#202c33] text-gray-900 dark:text-white rounded-2xl rounded-tl-xs px-4 py-2.5 max-w-[78%] shadow-xs border border-gray-200/60 dark:border-slate-800">
        <p className="text-[10px] font-black text-emerald-600 dark:text-emerald-400 mb-0.5">{msg.senderName || "Driver"}</p>
        <p className="text-xs leading-relaxed whitespace-pre-wrap font-medium">{msg.message}</p>
        <div className="flex items-center justify-end gap-1.5 mt-1">
          <span className="text-[10px] text-gray-400 font-semibold">{fmtTime(msg.createdAt)}</span>
        </div>
      </div>
    </div>
  );
}

// ─── Main Component ───────────────────────────────────────────────────────────

export default function SellerBuyerChats({ provider, darkMode }: Props) {
  const sellerId = (provider?._id || provider?.id || "") as string;
  const sellerName = provider?.name || "Host";

  const [conversations, setConversations] = useState<ChatConversation[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [filterTab, setFilterTab] = useState<"all" | "unread">("all");
  const [selectedChat, setSelectedChat] = useState<ChatConversation | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [loadingMsgs, setLoadingMsgs] = useState(false);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [buyerTyping, setBuyerTyping] = useState(false);
  const [showInfoDrawer, setShowInfoDrawer] = useState(false);

  const socketRef = useRef<Socket | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const activeBookingIdRef = useRef<string | null>(null);
  const typingTimer = useRef<any>(null);
  const msgPollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // ── Load Seller's Active Buyer Booking Chats ───────────────────────────────
  const fetchMyChats = useCallback(async () => {
    try {
      setLoading(true);
      const res = await getMyBookingChats();
      if (res?.chats) {
        setConversations(res.chats);
      }
    } catch (err) {
      console.error("[SellerBuyerChats] Error loading chats", err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchMyChats();
  }, [fetchMyChats]);

  // ── Socket Connection ──────────────────────────────────────────────────────
  useEffect(() => {
    if (!sellerId) return;
    const SOCKET_URL = (() => {
      const raw = (import.meta as any).env?.VITE_SOCKET_URL || (import.meta as any).env?.VITE_BASE_URL;
      if (raw) return raw;
      // Same-origin fallback — a hardcoded :5000 bypasses nginx's /socket.io/
      // proxy and fails on any deployment where the backend port isn't
      // published directly to the host.
      return window.location.origin;
    })();

    const sock = io(SOCKET_URL, {
      transports: ["websocket", "polling"],
      withCredentials: true,
      auth: {
        userId: sellerId,
        name: sellerName,
        role: "seller",
        token: localStorage.getItem("token") || "",
      },
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1000,
    });
    socketRef.current = sock;

    sock.on("connect", () => {
      sock.emit("join-seller", sellerId);
    });

    sock.on("booking_chat_message", ({ bookingId, message }: any) => {
      if (activeBookingIdRef.current && String(bookingId) === String(activeBookingIdRef.current)) {
        setMessages((prev) => {
          const filtered = prev.filter(
            (m) => !String(m._id).startsWith("opt-") || m.message !== message.message
          );
          if (filtered.some((m) => String(m._id) === String(message._id))) return filtered;
          return [...filtered, message];
        });
      }
      fetchMyChats();
    });

    // `booking_chat_message` is room-scoped to whichever single conversation
    // is currently open (join_booking_chat / leave_booking_chat below) — a
    // message on any OTHER buyer's thread never reaches this socket at all,
    // so the list only ever refreshed for whichever chat happened to be open.
    // `booking_chat_unread_count`, in contrast, is broadcast to `seller-{id}`
    // for EVERY incoming message regardless of which room is joined (see
    // emitBookingChatUnreadCounts on the backend) — this socket is already in
    // that room via `join-seller` above, so listening here is enough to make
    // the whole list (badges + last-message preview) live for every thread,
    // not just the one that's open.
    sock.on("booking_chat_unread_count", ({ role }: any) => {
      if (role !== "seller") return;
      fetchMyChats();
    });

    sock.on("booking_chat_typing", ({ bookingId, isTyping, senderId }: any) => {
      if (String(senderId) === String(sellerId)) return;
      if (activeBookingIdRef.current && String(bookingId) === String(activeBookingIdRef.current)) {
        setBuyerTyping(isTyping);
      }
    });

    return () => {
      sock.disconnect();
      socketRef.current = null;
    };
  }, [sellerId, sellerName, fetchMyChats]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, buyerTyping]);

  // ── Open a Conversation ────────────────────────────────────────────────────
  const openConversation = async (chat: ChatConversation) => {
    const bookingId = chat.bookingId?._id || chat.bookingId || chat._id;
    setSelectedChat(chat);
    setMessages([]);
    setBuyerTyping(false);
    setInput("");
    setLoadingMsgs(true);
    setShowInfoDrawer(false);

    if (activeBookingIdRef.current && socketRef.current) {
      socketRef.current.emit("leave_booking_chat", { bookingId: activeBookingIdRef.current });
    }

    activeBookingIdRef.current = bookingId;

    if (socketRef.current?.connected) {
      socketRef.current.emit("join_booking_chat", { bookingId });
    }

    // Start 3s poll on this conversation so messages arrive without refresh
    if (msgPollRef.current) clearInterval(msgPollRef.current);
    msgPollRef.current = setInterval(async () => {
      if (!activeBookingIdRef.current) return;
      try {
        const pollRes = await getBookingChatConversation(activeBookingIdRef.current);
        const incoming = pollRes?.messages || [];
        if (!incoming.length) return;
        setMessages(prev => {
          const ids = new Set(prev.filter(m => !String(m._id).startsWith("opt-")).map(m => String(m._id)));
          const fresh = incoming.filter((m: Message) => !ids.has(String(m._id)));
          if (!fresh.length) return prev;
          return [...prev.filter(m => !String(m._id).startsWith("opt-")), ...fresh];
        });
      } catch { /* non-fatal */ }
    }, 3000);

    try {
      const res = await getBookingChatConversation(bookingId);
      if (res?.messages) {
        setMessages(res.messages);
      }
      await markBookingChatAsRead(bookingId);
      fetchMyChats();
    } catch (err) {
      console.error(err);
    } finally {
      setLoadingMsgs(false);
    }
  };

  // ── Send Message to Driver ─────────────────────────────────────────────────
  const handleSend = async () => {
    const text = input.trim();
    if (!text || sending || !selectedChat) return;

    const bookingId = selectedChat.bookingId?._id || selectedChat.bookingId || selectedChat._id;
    setInput("");
    setSending(true);

    const optId = `opt-${Date.now()}`;
    const optimistic: Message = {
      _id: optId,
      senderRole: "seller",
      senderName: sellerName,
      senderId: sellerId,
      message: text,
      createdAt: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, optimistic]);

    try {
      const res: any = await postBookingChatMessage(bookingId, text);
      const saved = res?.message as Message | undefined;
      setMessages((prev) => {
        const withoutOpt = prev.filter(m => String(m._id) !== optId);
        if (!saved?._id) return withoutOpt;
        if (withoutOpt.some(m => String(m._id) === String(saved._id))) return withoutOpt;
        return [...withoutOpt, saved];
      });
    } catch (err) {
      console.error(err);
      setMessages(prev => prev.filter(m => String(m._id) !== optId));
    } finally {
      setSending(false);
    }
  };

  const handleInputChange = (val: string) => {
    setInput(val);
    if (!selectedChat || !socketRef.current?.connected) return;
    const bookingId = selectedChat.bookingId?._id || selectedChat.bookingId || selectedChat._id;

    socketRef.current.emit("booking_chat_typing", { bookingId, isTyping: true });
    if (typingTimer.current) clearTimeout(typingTimer.current);
    typingTimer.current = setTimeout(() => {
      socketRef.current?.emit("booking_chat_typing", { bookingId, isTyping: false });
    }, 1500);
  };

  // Filter conversations
  const filtered = conversations
    .filter((c) => filterTab === "all" || Number(c.unreadCounts?.seller || 0) > 0)
    .filter((c) => {
      if (!search.trim()) return true;
      const q = search.toLowerCase();
      const buyerName = (c.buyerId?.name || "").toLowerCase();
      const spaceTitle = (c.parkingSpaceId?.title || "").toLowerCase();
      const vehicleNum = (c.bookingId?.vehicleNumber || "").toLowerCase();
      return buyerName.includes(q) || spaceTitle.includes(q) || vehicleNum.includes(q);
    });

  const totalUnread = conversations.reduce(
    (sum, c) => sum + Number(c.unreadCounts?.seller || 0),
    0
  );

  return (
    <div
      className={`h-[calc(100vh-64px)] flex border rounded-3xl overflow-hidden shadow-2xl ${
        darkMode ? "bg-slate-900 border-slate-800 text-white" : "bg-white border-gray-200 text-gray-800"
      }`}
    >
      {/* ── Left Sidebar: Driver Conversations List ── */}
      <div
        className={`w-80 md:w-96 flex flex-col border-r shrink-0 ${
          darkMode ? "bg-[#111b21] border-slate-800" : "bg-white border-gray-200"
        }`}
      >
        {/* Header Bar */}
        <div className="p-4 border-b dark:border-slate-800 bg-gradient-to-r from-teal-900 via-emerald-800 to-teal-900 text-white flex items-center justify-between shadow-md">
          <div className="flex items-center gap-2.5">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse" />
            <h2 className="text-sm font-black tracking-wide">Buyer Booking Chats</h2>
          </div>

          <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/30 text-emerald-300 font-extrabold text-[10px] uppercase">
            {conversations.length} Active
          </span>
        </div>

        {/* Search & Filter Bar */}
        <div className="p-3 border-b dark:border-slate-800 space-y-2 bg-gray-50/50 dark:bg-slate-900/50">
          <div className="relative flex items-center">
            <div className="absolute left-3 text-gray-400">
              <SearchIcon />
            </div>
            <input
              type="text"
              placeholder="Search driver, space, vehicle number..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-9 pr-3 py-2 rounded-2xl border text-xs outline-none transition-all bg-white dark:bg-slate-800 border-gray-200 dark:border-slate-700 text-gray-800 dark:text-white focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20 font-medium"
            />
          </div>

          {/* Filter Pills */}
          <div className="flex items-center gap-2 pt-0.5">
            <button
              onClick={() => setFilterTab("all")}
              className={`flex-1 py-1 rounded-xl font-extrabold text-[10px] uppercase tracking-wider transition-all ${
                filterTab === "all"
                  ? "bg-teal-700 text-white shadow-xs"
                  : "bg-gray-100 dark:bg-slate-800 text-gray-500 dark:text-gray-400 hover:bg-gray-200"
              }`}
            >
              All Chats ({conversations.length})
            </button>
            <button
              onClick={() => setFilterTab("unread")}
              className={`flex-1 py-1 rounded-xl font-extrabold text-[10px] uppercase tracking-wider transition-all flex items-center justify-center gap-1 ${
                filterTab === "unread"
                  ? "bg-emerald-600 text-white shadow-xs"
                  : "bg-gray-100 dark:bg-slate-800 text-gray-500 dark:text-gray-400 hover:bg-gray-200"
              }`}
            >
              <span>Unread</span>
              {totalUnread > 0 && (
                <span className="w-4 h-4 rounded-full bg-red-500 text-white text-[9px] font-black flex items-center justify-center">
                  {totalUnread}
                </span>
              )}
            </button>
          </div>
        </div>

        {/* Conversation Cards List */}
        <div className="flex-1 overflow-y-auto divide-y divide-gray-100 dark:divide-slate-800/60">
          {loading ? (
            <div className="p-10 text-center text-xs font-semibold text-gray-400 animate-pulse">
              Loading active driver chats...
            </div>
          ) : filtered.length === 0 ? (
            <div className="p-10 text-center flex flex-col items-center">
              <div className="w-10 h-10 rounded-full bg-teal-50 dark:bg-slate-800 text-teal-600 flex items-center justify-center mb-2 text-lg">
                💬
              </div>
              <p className="text-xs font-bold text-gray-600 dark:text-gray-300">No active driver chats</p>
              <p className="text-[10px] text-gray-400 mt-1 max-w-xs">
                Chats appear automatically when buyers book your parking space.
              </p>
            </div>
          ) : (
            filtered.map((c) => {
              const activeId = selectedChat?.bookingId?._id || selectedChat?._id;
              const chatId = c.bookingId?._id || c._id;
              const isSelected = activeId === chatId;
              const buyerName = c.buyerId?.name || "Driver";
              const spaceTitle = c.parkingSpaceId?.title || "Parking Spot";
              const vehicleNum = c.bookingId?.vehicleNumber;

              return (
                <div
                  key={c._id}
                  onClick={() => openConversation(c)}
                  className={`w-full text-left p-3.5 flex items-start gap-3 transition-all relative cursor-pointer group border-l-4 ${
                    isSelected
                      ? "bg-teal-50/80 dark:bg-slate-800/90 border-l-teal-600"
                      : "border-l-transparent hover:bg-gray-50 dark:hover:bg-slate-800/40"
                  }`}
                >
                  {/* Driver Avatar */}
                  <div className="relative shrink-0">
                    <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-teal-600 to-emerald-500 text-white font-black text-sm flex items-center justify-center shadow-md">
                      {av(buyerName)}
                    </div>
                    <span className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full bg-emerald-500 border-2 border-white dark:border-slate-900" />
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between mb-0.5">
                      <h4 className="text-xs font-black text-gray-900 dark:text-white truncate">
                        {buyerName}
                      </h4>
                      <span className="text-[10px] font-semibold text-gray-400">
                        {fmtListTime(c.lastMessageAt || (c as any).updatedAt)}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5 mb-1">
                      <span className="text-[10px] font-extrabold text-teal-700 dark:text-teal-400 truncate max-w-[120px]">
                        🅿️ {spaceTitle}
                      </span>
                      {vehicleNum && (
                        <span className="text-[9px] font-black uppercase px-1.5 py-0.2 rounded-md bg-amber-100 text-amber-900 border border-amber-200 shrink-0">
                          {vehicleNum}
                        </span>
                      )}
                    </div>

                    <p className="text-[11px] font-medium text-gray-500 dark:text-gray-400 truncate">
                      {c.lastMessage || "Tap to chat with driver"}
                    </p>
                  </div>

                  {Number(c.unreadCounts?.seller || 0) > 0 && (
                    <span className="absolute right-3.5 bottom-3.5 min-w-[18px] h-4.5 rounded-full bg-[#00a884] text-white font-black text-[9px] flex items-center justify-center px-1 shadow-md animate-bounce">
                      {c.unreadCounts.seller}
                    </span>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* ── Right Chat Area ── */}
      <div className={`flex-1 flex flex-col relative ${darkMode ? "bg-[#0b141a]" : "bg-[#efeae2]"}`}>
        {selectedChat ? (
          <>
            {/* Active Header Bar */}
            <div className="p-3 px-5 border-b bg-white dark:bg-[#202c33] dark:border-slate-800 flex items-center justify-between shadow-xs z-10 backdrop-blur-md">
              <div
                className="flex items-center gap-3 cursor-pointer"
                onClick={() => setShowInfoDrawer(!showInfoDrawer)}
              >
                <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-teal-600 to-emerald-500 text-white font-black text-sm flex items-center justify-center shadow-md">
                  {av(selectedChat.buyerId?.name || "Driver")}
                </div>
                <div>
                  <h3 className="text-xs font-black text-gray-900 dark:text-white flex items-center gap-2">
                    {selectedChat.buyerId?.name || "Driver"}
                    {selectedChat.bookingId?.vehicleNumber && (
                      <span className="text-[9px] font-black uppercase px-1.5 py-0.5 rounded-md bg-amber-100 text-amber-900 border border-amber-200">
                        {selectedChat.bookingId.vehicleNumber}
                      </span>
                    )}
                  </h3>
                  <p className="text-[11px] font-bold text-teal-600 dark:text-teal-400">
                    {buyerTyping ? (
                      <span className="text-[#25d366] font-extrabold animate-pulse">
                        Driver is typing...
                      </span>
                    ) : (
                      selectedChat.parkingSpaceId?.title || "Active Parking Spot"
                    )}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {selectedChat.buyerId?.phone && (
                  <a
                    href={`tel:${selectedChat.buyerId.phone}`}
                    className="flex items-center gap-1.5 px-3.5 py-2 rounded-2xl bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 font-extrabold text-xs hover:bg-teal-100 transition-all active:scale-95 border border-teal-200/50"
                  >
                    <PhoneIcon />
                    <span>Call Driver</span>
                  </a>
                )}

                <button
                  type="button"
                  onClick={() => setShowInfoDrawer(!showInfoDrawer)}
                  className="p-2 rounded-2xl bg-gray-100 dark:bg-slate-800 text-gray-600 dark:text-gray-300 hover:bg-gray-200 transition-all"
                >
                  <InfoIcon />
                </button>
              </div>
            </div>

            {/* Chat Messages Body */}
            <div className="flex-1 overflow-y-auto p-5 space-y-2">
              {loadingMsgs ? (
                <div className="text-center text-xs font-semibold text-gray-400 py-10">
                  Loading driver conversation...
                </div>
              ) : messages.length === 0 ? (
                <div className="text-center text-xs font-semibold text-gray-400 py-10">
                  No messages yet. Send a message to start!
                </div>
              ) : (
                messages.map((m) => (
                  <Bubble
                    key={m._id}
                    msg={m}
                    sellerId={sellerId}
                    buyerId={selectedChat.buyerId?._id || selectedChat.buyerId}
                  />
                ))
              )}
              {buyerTyping && (
                <div className="flex justify-start mb-2">
                  <div className="bg-white dark:bg-[#202c33] px-4 py-2 rounded-2xl rounded-tl-xs text-xs text-[#25d366] font-extrabold animate-pulse shadow-xs border border-gray-100 dark:border-slate-800">
                    Driver is typing...
                  </div>
                </div>
              )}
              <div ref={endRef} />
            </div>

            {/* Input Bar */}
            <div className="p-3 border-t bg-white dark:bg-[#202c33] dark:border-slate-800 flex items-center gap-3 z-10">
              <input
                type="text"
                placeholder="Type a message to the driver..."
                value={input}
                onChange={(e) => handleInputChange(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && !e.shiftKey && handleSend()}
                className="flex-1 px-4 py-2.5 rounded-2xl border text-xs outline-none transition-all bg-gray-50 dark:bg-[#2a3942] border-gray-200 dark:border-slate-700 text-gray-800 dark:text-white font-medium focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20"
              />
              <button
                type="button"
                onClick={handleSend}
                disabled={!input.trim() || sending}
                className="w-10 h-10 rounded-2xl bg-[#00a884] text-white flex items-center justify-center disabled:opacity-50 hover:bg-[#008f70] active:scale-95 transition-all shadow-md shrink-0"
              >
                <SendIcon />
              </button>
            </div>

            {/* Driver Details Slide-Over Drawer */}
            {showInfoDrawer && (
              <div className="absolute right-0 top-14 bottom-0 w-80 bg-white dark:bg-[#202c33] border-l dark:border-slate-800 shadow-2xl p-5 z-20 flex flex-col gap-4 animate-slideIn">
                <div className="flex items-center justify-between border-b pb-3 dark:border-slate-700">
                  <h4 className="text-xs font-black uppercase text-gray-400 tracking-wider">
                    Driver & Booking Details
                  </h4>
                  <button
                    type="button"
                    onClick={() => setShowInfoDrawer(false)}
                    className="text-gray-400 hover:text-gray-600"
                  >
                    <CloseIcon />
                  </button>
                </div>

                <div className="flex flex-col items-center text-center my-2">
                  <div className="w-16 h-16 rounded-full bg-gradient-to-br from-teal-600 to-emerald-500 text-white font-black text-2xl flex items-center justify-center shadow-lg mb-2">
                    {av(selectedChat.buyerId?.name || "Driver")}
                  </div>
                  <h3 className="text-sm font-black text-gray-900 dark:text-white">
                    {selectedChat.buyerId?.name || "Driver"}
                  </h3>
                  <p className="text-xs font-semibold text-teal-600 dark:text-teal-400">
                    {selectedChat.buyerId?.phone || "No phone listed"}
                  </p>
                </div>

                <div className="space-y-3 text-xs bg-gray-50 dark:bg-slate-800/60 p-4 rounded-2xl border dark:border-slate-700">
                  <div>
                    <p className="text-[10px] font-extrabold text-gray-400 uppercase">
                      Parking Location
                    </p>
                    <p className="font-bold text-gray-800 dark:text-gray-200 mt-0.5">
                      {selectedChat.parkingSpaceId?.title || "Parking Spot"}
                    </p>
                  </div>
                  {selectedChat.bookingId?.vehicleNumber && (
                    <div>
                      <p className="text-[10px] font-extrabold text-gray-400 uppercase">
                        Vehicle Plate
                      </p>
                      <p className="font-black text-amber-900 bg-amber-100 inline-block px-2 py-0.5 rounded-md border border-amber-200 uppercase mt-0.5">
                        {selectedChat.bookingId.vehicleNumber}
                      </p>
                    </div>
                  )}
                  {selectedChat.bookingId?.status && (
                    <div>
                      <p className="text-[10px] font-extrabold text-gray-400 uppercase">
                        Booking Status
                      </p>
                      <span className="inline-block font-extrabold uppercase text-[10px] px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800 dark:bg-emerald-900 dark:text-emerald-200 mt-0.5">
                        {selectedChat.bookingId.status}
                      </span>
                    </div>
                  )}
                </div>

                {selectedChat.buyerId?.phone && (
                  <a
                    href={`tel:${selectedChat.buyerId.phone}`}
                    className="w-full py-3 rounded-2xl bg-[#00a884] text-white font-black text-xs text-center shadow-md hover:bg-[#008f70] active:scale-95 transition-all"
                  >
                    Call Driver Now
                  </a>
                )}
              </div>
            )}
          </>
        ) : (
          /* ── Premium Glassmorphic Empty State ── */
          <div className="flex-1 flex flex-col items-center justify-center text-center p-6 bg-gradient-to-b from-gray-50/50 via-teal-50/30 to-emerald-50/40 dark:from-slate-900 dark:to-slate-950">
            <div className="max-w-md w-full p-8 rounded-3xl bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl border border-white/50 dark:border-slate-800 shadow-xl flex flex-col items-center">
              {/* Glowing Icon */}
              <div className="relative mb-5">
                <div className="absolute inset-0 rounded-full bg-emerald-500/20 blur-xl animate-pulse" />
                <div className="relative w-20 h-20 rounded-3xl bg-gradient-to-tr from-teal-600 to-emerald-500 text-white flex items-center justify-center text-3xl shadow-lg">
                  💬
                </div>
              </div>

              <h3 className="text-xl font-black text-gray-900 dark:text-white">
                Host & Driver Messaging Hub
              </h3>
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-2 leading-relaxed font-medium">
                Select an active driver from the left sidebar to start real-time WhatsApp-style chats, view double-blue tick read receipts, and manage parking communications.
              </p>

              {/* Feature Highlights Grid */}
              <div className="grid grid-cols-2 gap-2.5 w-full mt-6 text-left">
                <div className="p-3 rounded-2xl bg-gray-50 dark:bg-slate-800/60 border border-gray-100 dark:border-slate-700/60">
                  <span className="text-emerald-600 font-extrabold text-xs block mb-0.5">⚡ Real-Time</span>
                  <span className="text-[10px] text-gray-500 dark:text-gray-400">Instant driver message delivery</span>
                </div>
                <div className="p-3 rounded-2xl bg-gray-50 dark:bg-slate-800/60 border border-gray-100 dark:border-slate-700/60">
                  <span className="text-teal-600 font-extrabold text-xs block mb-0.5">✔️✔️ Read Receipts</span>
                  <span className="text-[10px] text-gray-500 dark:text-gray-400">Double blue tick status</span>
                </div>
                <div className="p-3 rounded-2xl bg-gray-50 dark:bg-slate-800/60 border border-gray-100 dark:border-slate-700/60">
                  <span className="text-amber-600 font-extrabold text-xs block mb-0.5">🚗 Plate Details</span>
                  <span className="text-[10px] text-gray-500 dark:text-gray-400">Driver vehicle plate numbers</span>
                </div>
                <div className="p-3 rounded-2xl bg-gray-50 dark:bg-slate-800/60 border border-gray-100 dark:border-slate-700/60">
                  <span className="text-blue-600 font-extrabold text-xs block mb-0.5">📞 Direct Call</span>
                  <span className="text-[10px] text-gray-500 dark:text-gray-400">One-tap phone connection</span>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
