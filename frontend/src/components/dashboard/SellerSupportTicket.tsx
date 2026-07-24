import React, { useState, useEffect, useRef, useCallback } from "react";
import { io, Socket } from "socket.io-client";
import { ticketApi, chatApi, Ticket, TicketStatus, Message } from "../../chatsupport/services/api";

interface Props {
  provider: { _id?: string; id?: string; name?: string } | null;
  darkMode?: boolean;
}

type ViewMode = "list" | "create" | "chat";

const fmtDate = (dt?: string) => {
  if (!dt) return "";
  try {
    return new Date(dt).toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return "";
  }
};

const getStatusBadge = (status: TicketStatus) => {
  switch (status) {
    case "open":
      return "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 border-emerald-200";
    case "pending":
      return "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 border-amber-200";
    case "resolved":
      return "bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300 border-blue-200";
    case "closed":
      return "bg-gray-100 text-gray-700 dark:bg-slate-800 dark:text-gray-300 border-gray-200";
    default:
      return "bg-teal-100 text-teal-800";
  }
};

const CATEGORIES = [
  { id: "payment", label: "Payout & Earnings", icon: "💰", desc: "Bank transfers, commission, payout delays" },
  { id: "parking_issue", label: "Space Listing & Approval", icon: "🅿️", desc: "Listing verification, spot details, map pins" },
  { id: "booking", label: "Walk-in & Customer Booking", icon: "🚗", desc: "Customer check-in disputes, overstay issues" },
  { id: "account", label: "Account & KYC", icon: "👤", desc: "KYC verification, document uploads, login" },
  { id: "general", label: "General Support", icon: "💬", desc: "Other queries for company management" },
];

export default function SellerSupportTicket({ provider, darkMode }: Props) {
  const sellerId = (provider?._id || provider?.id || "") as string;
  const sellerName = provider?.name || "Host";

  const [view, setView] = useState<ViewMode>("list");
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [loadingList, setLoadingList] = useState(true);
  const [activeTicket, setActiveTicket] = useState<Ticket | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [loadingMsgs, setLoadingMsgs] = useState(false);
  const [inputMsg, setInputMsg] = useState("");
  const [sendingMsg, setSendingMsg] = useState(false);

  // Form State for New Ticket
  const [category, setCategory] = useState("payment");
  const [subject, setSubject] = useState("");
  const [description, setDescription] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState("");

  const socketRef = useRef<Socket | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  // ── Fetch Seller's Raised Tickets ───────────────────────────────────────────
  const fetchMyTickets = useCallback(async () => {
    try {
      setLoadingList(true);
      const res = await ticketApi.list();
      if (res?.tickets) {
        setTickets(res.tickets);
      }
    } catch (err) {
      console.error("[SellerSupport] failed to fetch tickets", err);
    } finally {
      setLoadingList(false);
    }
  }, []);

  useEffect(() => {
    fetchMyTickets();
  }, [fetchMyTickets]);

  // ── Socket Handler for Live Chat ─────────────────────────────────────────────
  useEffect(() => {
    if (!sellerId) return;
    // Same-origin fallback, not a hardcoded host:port — "http://localhost:5000"
    // points at the VISITOR'S OWN machine, never the server, on any real deployment.
    const SOCKET_URL = (import.meta as any).env?.VITE_SOCKET_URL || (import.meta as any).env?.VITE_BASE_URL || window.location.origin;

    const sock = io(SOCKET_URL, {
      transports: ["websocket", "polling"],
      withCredentials: true,
      auth: { userId: sellerId, name: sellerName, role: "seller", token: localStorage.getItem("token") || "" },
    });
    socketRef.current = sock;

    sock.on("chat_message", (msg: any) => {
      if (activeTicket && String(msg.ticketId) === String(activeTicket._id)) {
        setMessages((prev) => {
          if (prev.some((m) => String(m._id) === String(msg._id))) return prev;
          return [...prev, msg];
        });
      }
    });

    sock.on("ticket_closed", ({ ticketId }: { ticketId: string }) => {
      setTickets((prev) =>
        prev.map((t) => (String(t._id) === String(ticketId) ? { ...t, status: "closed" as TicketStatus } : t))
      );
      setActiveTicket((prev) =>
        prev && String(prev._id) === String(ticketId) ? { ...prev, status: "closed" as TicketStatus } : prev
      );
    });

    return () => {
      sock.disconnect();
      socketRef.current = null;
    };
  }, [sellerId, activeTicket]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  // ── Open Ticket Chat ────────────────────────────────────────────────────────
  const handleOpenChat = async (t: Ticket) => {
    setActiveTicket(t);
    setView("chat");
    setMessages([]);
    setLoadingMsgs(true);

    if (socketRef.current?.connected) {
      socketRef.current.emit("join_ticket_room", t._id);
    }

    try {
      const res = await chatApi.getMessages(t._id);
      if (res?.messages) {
        setMessages(res.messages);
      }
      chatApi.markRead(t._id).catch(() => {});
    } catch (err) {
      console.error(err);
    } finally {
      setLoadingMsgs(false);
    }
  };

  // ── Submit New Ticket to Company ────────────────────────────────────────────
  const handleCreateTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subject.trim() || !description.trim()) {
      setFormError("Please fill out both the subject and description.");
      return;
    }

    try {
      setSubmitting(true);
      setFormError("");

      const res = await ticketApi.create({
        subject: subject.trim(),
        category: category as any,
        metadata: {
          sellerId,
          sellerName,
          initialDescription: description.trim(),
        },
      });

      if (res?.ticket) {
        // Send initial message if description provided
        if (description.trim() && res.ticket._id) {
          try {
            await chatApi.sendMessage(res.ticket._id, description.trim());
          } catch {}
        }
        await fetchMyTickets();
        handleOpenChat(res.ticket);
        setSubject("");
        setDescription("");
      }
    } catch (err: any) {
      setFormError(err.message || "Failed to create support ticket. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  // ── Send Message in Ticket ──────────────────────────────────────────────────
  const handleSendMessage = async () => {
    const text = inputMsg.trim();
    if (!text || sendingMsg || !activeTicket) return;

    setInputMsg("");
    setSendingMsg(true);

    const optimistic: Message = {
      _id: `opt-${Date.now()}`,
      senderRole: "seller",
      message: text,
      createdAt: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, optimistic]);

    try {
      await chatApi.sendMessage(activeTicket._id, text);
    } catch (err) {
      console.error(err);
    } finally {
      setSendingMsg(false);
    }
  };

  return (
    <div className={`max-w-6xl mx-auto p-4 md:p-6 ${darkMode ? "text-white" : "text-gray-800"}`}>
      
      {/* ── Main Header ── */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6 pb-4 border-b dark:border-slate-800">
        <div>
          <h1 className="text-xl md:text-2xl font-black flex items-center gap-3 text-teal-800 dark:text-teal-400">
            <span className="p-2 rounded-xl bg-teal-100 dark:bg-teal-950 text-teal-700 dark:text-teal-300">🏢</span>
            Company Support Tickets
          </h1>
          <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
            Need assistance with payouts, parking space approval, or account queries? Contact Company Management.
          </p>
        </div>

        {view === "list" && (
          <button
            onClick={() => setView("create")}
            className="px-5 py-2.5 rounded-2xl bg-linear-to-r from-teal-600 to-emerald-600 text-white font-extrabold text-xs shadow-md hover:from-teal-700 hover:to-emerald-700 active:scale-95 transition-all flex items-center gap-2 shrink-0"
          >
            <span>+</span> Raise Ticket to Company
          </button>
        )}

        {view !== "list" && (
          <button
            onClick={() => setView("list")}
            className="px-4 py-2 rounded-xl border border-gray-300 dark:border-slate-700 text-xs font-bold hover:bg-gray-100 dark:hover:bg-slate-800 transition-all flex items-center gap-1.5 shrink-0"
          >
            ← Back to Tickets List
          </button>
        )}
      </div>

      {/* ── VIEW 1: TICKET LIST ── */}
      {view === "list" && (
        <div className="space-y-6">
          {/* Quick Help Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="p-4 rounded-2xl bg-teal-50/70 dark:bg-teal-950/30 border border-teal-100 dark:border-teal-900/50">
              <span className="text-xl">💰</span>
              <h4 className="text-xs font-black text-teal-900 dark:text-teal-300 mt-2">Payout & Bank Queries</h4>
              <p className="text-[11px] text-teal-700 dark:text-teal-400 mt-0.5">Issues regarding weekly settlement or bank account setup.</p>
            </div>
            <div className="p-4 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-100 dark:border-emerald-900/50">
              <span className="text-xl">🅿️</span>
              <h4 className="text-xs font-black text-emerald-900 dark:text-emerald-300 mt-2">Space Listing Approval</h4>
              <p className="text-[11px] text-emerald-700 dark:text-emerald-400 mt-0.5">Get help with verification or map coordinates updates.</p>
            </div>
            <div className="p-4 rounded-2xl bg-blue-50/70 dark:bg-blue-950/30 border border-blue-100 dark:border-blue-900/50">
              <span className="text-xl">👤</span>
              <h4 className="text-xs font-black text-blue-900 dark:text-blue-300 mt-2">Account & Verification</h4>
              <p className="text-[11px] text-blue-700 dark:text-blue-400 mt-0.5">Contact company desk for document updates & account security.</p>
            </div>
          </div>

          {/* Ticket Table / List */}
          <div className={`rounded-3xl border shadow-xs overflow-hidden ${darkMode ? "bg-slate-900 border-slate-800" : "bg-white border-gray-200"}`}>
            <div className="p-4 border-b dark:border-slate-800 bg-gray-50/60 dark:bg-slate-800/40 flex items-center justify-between">
              <h3 className="text-xs font-black uppercase text-gray-500 tracking-wider">Your Active Tickets</h3>
              <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-teal-100 text-teal-800 dark:bg-teal-950 dark:text-teal-300">
                {tickets.length} Tickets
              </span>
            </div>

            <div className="divide-y divide-gray-100 dark:divide-slate-800">
              {loadingList ? (
                <div className="p-10 text-center text-xs font-semibold text-gray-400 animate-pulse">Loading company tickets...</div>
              ) : tickets.length === 0 ? (
                <div className="p-12 text-center flex flex-col items-center">
                  <div className="w-12 h-12 rounded-full bg-teal-50 dark:bg-slate-800 text-teal-600 flex items-center justify-center mb-3 text-xl">
                    📩
                  </div>
                  <h4 className="text-sm font-bold text-gray-700 dark:text-gray-200">No support tickets raised yet</h4>
                  <p className="text-xs text-gray-400 mt-1 max-w-xs">Have a question or problem? Click "+ Raise Ticket to Company" to contact support.</p>
                </div>
              ) : (
                tickets.map((t) => (
                  <div
                    key={t._id}
                    onClick={() => handleOpenChat(t)}
                    className="p-4 hover:bg-gray-50 dark:hover:bg-slate-800/60 transition-all cursor-pointer flex items-center justify-between gap-4"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 mb-1">
                        <span className={`text-[10px] font-black uppercase px-2 py-0.5 rounded-md border ${getStatusBadge(t.status)}`}>
                          {t.status}
                        </span>
                        <span className="text-[11px] font-extrabold text-teal-600 dark:text-teal-400 capitalize">
                          {t.category.replace("_", " ")}
                        </span>
                      </div>
                      <h4 className="text-xs font-bold text-gray-900 dark:text-white truncate">{t.subject}</h4>
                      <p className="text-[10px] text-gray-400 mt-0.5">Ticket ID: #{t._id.slice(-6).toUpperCase()} • Raised on {fmtDate(t.createdAt)}</p>
                    </div>

                    <button
                      type="button"
                      onClick={(e) => { e.stopPropagation(); handleOpenChat(t); }}
                      className="px-3.5 py-1.5 rounded-xl bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 font-extrabold text-xs hover:bg-teal-100 transition-all shrink-0"
                    >
                      Open Chat →
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* ── VIEW 2: CREATE NEW TICKET FORM ── */}
      {view === "create" && (
        <div className={`max-w-2xl mx-auto rounded-3xl border p-6 shadow-xl ${darkMode ? "bg-slate-900 border-slate-800" : "bg-white border-gray-200"}`}>
          <div className="mb-6">
            <h2 className="text-lg font-black text-teal-800 dark:text-teal-400">Raise Ticket to Company Support</h2>
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">Our support captains and company team will review your ticket and reply shortly.</p>
          </div>

          {formError && (
            <div className="mb-4 p-3 rounded-xl bg-red-50 text-red-700 dark:bg-red-950/50 dark:text-red-300 text-xs font-semibold border border-red-200">
              ⚠️ {formError}
            </div>
          )}

          <form onSubmit={handleCreateTicket} className="space-y-5">
            {/* Category Selection */}
            <div>
              <label className="block text-xs font-extrabold uppercase text-gray-500 mb-2">Select Issue Category</label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {CATEGORIES.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setCategory(cat.id)}
                    className={`p-3 rounded-2xl text-left border transition-all flex items-start gap-3 ${
                      category === cat.id
                        ? "border-teal-500 bg-teal-50/70 dark:bg-teal-950/50 text-teal-900 dark:text-teal-200 ring-2 ring-teal-500/20"
                        : "border-gray-200 dark:border-slate-800 hover:border-gray-300 dark:hover:border-slate-700"
                    }`}
                  >
                    <span className="text-lg">{cat.icon}</span>
                    <div>
                      <p className="text-xs font-black">{cat.label}</p>
                      <p className="text-[10px] text-gray-500 dark:text-gray-400 mt-0.5">{cat.desc}</p>
                    </div>
                  </button>
                ))}
              </div>
            </div>

            {/* Subject */}
            <div>
              <label className="block text-xs font-extrabold uppercase text-gray-500 mb-1.5">Ticket Subject</label>
              <input
                type="text"
                placeholder="e.g. Payout not credited for booking #108"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                className="w-full px-4 py-3 rounded-2xl border text-xs outline-none transition-all bg-gray-50 dark:bg-slate-800 border-gray-200 dark:border-slate-700 focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20 font-medium"
              />
            </div>

            {/* Description */}
            <div>
              <label className="block text-xs font-extrabold uppercase text-gray-500 mb-1.5">Detailed Problem Description</label>
              <textarea
                rows={4}
                placeholder="Please describe your issue in detail so company support can assist you faster..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full px-4 py-3 rounded-2xl border text-xs outline-none transition-all bg-gray-50 dark:bg-slate-800 border-gray-200 dark:border-slate-700 focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20 font-medium resize-none"
              />
            </div>

            {/* Submit */}
            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setView("list")}
                className="px-5 py-2.5 rounded-2xl border text-xs font-bold text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-slate-800 transition-all"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-6 py-2.5 rounded-2xl bg-linear-to-r from-teal-600 to-emerald-600 text-white font-extrabold text-xs shadow-md hover:from-teal-700 hover:to-emerald-700 active:scale-95 transition-all disabled:opacity-50"
              >
                {submitting ? "Submitting Ticket..." : "Submit Ticket to Company Support"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ── VIEW 3: LIVE TICKET CHAT ── */}
      {view === "chat" && activeTicket && (
        <div className={`rounded-3xl border shadow-xl overflow-hidden flex flex-col h-[600px] ${darkMode ? "bg-slate-900 border-slate-800" : "bg-white border-gray-200"}`}>
          {/* Ticket Header */}
          <div className="p-4 border-b dark:border-slate-800 bg-gray-50/70 dark:bg-slate-800/70 flex items-center justify-between backdrop-blur-md">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <span className={`text-[10px] font-black uppercase px-2 py-0.5 rounded-md border ${getStatusBadge(activeTicket.status)}`}>
                  {activeTicket.status}
                </span>
                <span className="text-[11px] font-extrabold text-teal-600 dark:text-teal-400 uppercase">
                  #{activeTicket._id.slice(-6)}
                </span>
              </div>
              <h3 className="text-sm font-black text-gray-900 dark:text-white">{activeTicket.subject}</h3>
            </div>

            <span className="text-[11px] font-bold px-3 py-1 rounded-full bg-teal-50 text-teal-700 dark:bg-teal-950 dark:text-teal-300">
              Company Support Chat
            </span>
          </div>

          {/* Messages Body */}
          <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-slate-50/50 dark:bg-slate-900/50">
            {loadingMsgs ? (
              <div className="text-center text-xs font-semibold text-gray-400 py-10">Loading company responses...</div>
            ) : messages.length === 0 ? (
              <div className="text-center text-xs font-semibold text-gray-400 py-10">No messages yet. Company support will respond shortly.</div>
            ) : (
              messages.map((m) => {
                const isMe = m.senderRole === "seller";
                return (
                  <div key={m._id} className={`flex ${isMe ? "justify-end" : "justify-start"}`}>
                    <div className={`max-w-[78%] px-4 py-2.5 rounded-2xl text-xs shadow-xs ${
                      isMe
                        ? "bg-teal-600 text-white rounded-tr-xs"
                        : "bg-white dark:bg-slate-800 border dark:border-slate-700 text-gray-800 dark:text-white rounded-tl-xs"
                    }`}>
                      {!isMe && (
                        <p className="text-[10px] font-black text-emerald-600 dark:text-emerald-400 mb-0.5">
                          {m.senderRole === "agent" ? "SuperAdmin Support" : m.senderRole === "captain" ? "Support Captain" : "Company Desk"}
                        </p>
                      )}
                      <p className="leading-relaxed whitespace-pre-wrap font-medium">{m.message}</p>
                      <p className={`text-[9px] mt-1 text-right font-semibold ${isMe ? "text-teal-200" : "text-gray-400"}`}>
                        {fmtDate(m.createdAt)}
                      </p>
                    </div>
                  </div>
                );
              })
            )}
            <div ref={endRef} />
          </div>

          {/* Input Bar */}
          <div className="p-3 border-t dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center gap-2.5">
            <input
              type="text"
              placeholder="Reply to company support..."
              value={inputMsg}
              onChange={(e) => setInputMsg(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleSendMessage()}
              className="flex-1 px-4 py-2.5 rounded-xl border text-xs outline-none transition-all bg-gray-50 dark:bg-slate-800 border-gray-200 dark:border-slate-700 text-gray-800 dark:text-white font-medium focus:border-teal-500"
            />
            <button
              onClick={handleSendMessage}
              disabled={!inputMsg.trim() || sendingMsg}
              className="px-5 py-2.5 rounded-xl bg-teal-600 text-white font-extrabold text-xs disabled:opacity-50 hover:bg-teal-700 active:scale-95 transition-all shadow-md shrink-0"
            >
              Send
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
