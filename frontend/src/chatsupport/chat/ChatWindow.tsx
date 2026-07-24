import React, { useState, useRef, useEffect, useCallback, KeyboardEvent, ChangeEvent } from "react";
import { useSupport } from "../context/SupportContext";
import { useChat } from "../hooks/useChat";
import { voiceApi, ticketApi } from "../services/api";
import MessageBubble from "./MessageBubble";

interface Ticket {
  _id: string;
  status?: string;
  subject?: string;
  createdAt?: string;
  userName?: string;
  userId?: string;
  assignedAgent?: { agentId?: string; agentName?: string };
  metadata?: { sellerId?: string; sellerName?: string; [key: string]: any };
}

const SendIcon = () => (
  <svg width="15" height="15" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M6 12L3.269 3.126A59.768 59.768 0 0121.485 12 59.77 59.77 0 013.27 20.876L5.999 12zm0 0h7.5" />
  </svg>
);

const PhoneIcon = () => (
  <svg width="15" height="15" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 6.75c0 8.284 6.716 15 15 15h2.25a2.25 2.25 0 002.25-2.25v-1.372c0-.516-.351-.966-.852-1.091l-4.423-1.106c-.44-.11-.902.055-1.173.417l-.97 1.293c-.282.376-.769.542-1.21.38a12.035 12.035 0 01-7.143-7.143c-.162-.441.004-.928.38-1.21l1.293-.97c.363-.271.527-.734.417-1.173L6.963 3.102a1.125 1.125 0 00-1.091-.852H4.5A2.25 2.25 0 002.25 4.5v2.25z" />
  </svg>
);

const ChatWindow: React.FC<{ ticket: Ticket }> = ({ ticket }) => {
  const { user, socket } = useSupport();
  const { messages, typingUsers, isConnected, loading, sending, sendMessage, handleInputChange } = useChat(ticket, socket, user);

  const [input, setInput]             = useState("");
  const [callState, setCallState]     = useState<null | "loading" | "success" | "error">(null);
  const [callMessage, setCallMessage] = useState("");
  const [bookingCard, setBookingCard] = useState<any[] | null>(null);
  const [isClosed, setIsClosed]       = useState(ticket.status === "closed");
  const [endingChat, setEndingChat]   = useState(false);
  const [showEndConfirm, setShowEndConfirm] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Auto-scroll on new messages / typing
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, typingUsers]);

  // Listen for ticket_closed event from seller or system
  useEffect(() => {
    if (!socket) return;
    const handler = ({ ticketId }: { ticketId: string }) => {
      if (ticketId === ticket._id) setIsClosed(true);
    };
    socket.on("ticket_closed", handler);
    return () => { socket.off("ticket_closed", handler); };
  }, [socket, ticket._id]);

  // Detect booking query to show booking card
  useEffect(() => {
    if (messages.length < 2) return;
    const lastUser = [...messages].reverse().find((m: any) => m.senderRole === "buyer") as any;
    const lastAI   = [...messages].reverse().find((m: any) => m.senderRole === "ai") as any;
    if (!lastUser || !lastAI) return;
    const isBookingQuery = /\b(my booking|booking details|show booking|booking status|active booking|booking history|meri booking)\b/i.test(lastUser.message || "");
    const isGenericReply = /Home.*My Bookings|Find all bookings at/i.test(lastAI.message || "");
    if (!isBookingQuery || !isGenericReply) return;
    const token = localStorage.getItem("token");
    fetch(`${import.meta.env.VITE_BASE_URL || ""}/api/booking/my-bookings`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        const list: any[] = d?.bookings || d?.data || (Array.isArray(d) ? d : []);
        if (list.length > 0) setBookingCard(list.slice(0, 5));
      })
      .catch(() => {});
  }, [messages]);

  const handleSend = useCallback(async (text?: string) => {
    const msg = (text || input).trim();
    if (!msg || sending || isClosed) return;
    setInput("");
    await sendMessage(msg);
  }, [input, sending, sendMessage, isClosed]);

  const handleKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); handleSend(); }
  };

  const handleCall = async () => {
    setCallState("loading");
    setCallMessage("");
    try {
      await voiceApi.initiateCall(ticket._id);
      setCallState("success");
      setCallMessage("Call initiated! You'll receive a call shortly.");
    } catch (error: any) {
      setCallState("error");
      setCallMessage(error?.error || error?.message || "Couldn't initiate call. Please try again.");
    } finally {
      setTimeout(() => setCallState(null), 4000);
    }
  };

  const handleEndChat = async () => {
    setEndingChat(true);
    try {
      await ticketApi.updateStatus(ticket._id, "closed" as any);
      setIsClosed(true);
    } catch {
      // non-fatal
    } finally {
      setEndingChat(false);
      setShowEndConfirm(false);
    }
  };

  const agentAssigned  = !!ticket.assignedAgent?.agentId;
  const sellerLinked   = !!ticket.metadata?.sellerId;
  const captainLinked  = !!ticket.metadata?.captainId;
  const sellerName     = ticket.metadata?.sellerName  || "Your parking host";
  const captainName    = ticket.metadata?.captainName || "Area Captain";
  const humanActive    = agentAssigned || sellerLinked || captainLinked;
  const escalated      = messages.some((m) => (m as any).type === "system" && (m as any).message?.includes("agent"));

  const canRequestCall = !isClosed && (humanActive || escalated || messages.length >= 6);

  const [aiDisabled, setAiDisabled]   = useState(Boolean((ticket as any).aiDisabled));

  const handleToggleAi = async () => {
    const next = !aiDisabled;
    setAiDisabled(next);
    const token = localStorage.getItem("token");
    try {
      await fetch(`${import.meta.env.VITE_BASE_URL || ""}/api/chat/${ticket._id}/toggle-ai`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ disable: next }),
      });
    } catch (err) {
      console.warn("Toggle AI error:", err);
    }
  };

  let statusLabel = isClosed ? "Chat Ended" : aiDisabled ? "🚫 AI Disabled — Live Agent Only" : "AI Support - Online";
  if (!isClosed && agentAssigned)   statusLabel = "Agent " + (ticket.assignedAgent?.agentName ?? "") + " is with you";
  else if (!isClosed && captainLinked) statusLabel = "🛡️ Captain: " + captainName + " is handling your query";
  else if (!isClosed && sellerLinked)  statusLabel = "Host: " + sellerName + " is handling your query";
  else if (!isClosed && escalated)     statusLabel = "Connecting to a live agent...";

  const statusColor = isClosed
    ? { bg: "#f1f5f9", border: "#e2e8f0", text: "#64748b", dot: "#94a3b8" }
    : (agentAssigned || captainLinked)
      ? { bg: "#f0fdf4", border: "#99f6e4", text: "#0f766e", dot: "#14b8a6" }
      : sellerLinked
        ? { bg: "#f0fdf4", border: "#bbf7d0", text: "#166534", dot: "#22c55e" }
        : escalated
          ? { bg: "#fffbeb", border: "#fde68a", text: "#92400e", dot: "#f59e0b" }
          : { bg: "#f0f9ff", border: "#bae6fd", text: "#0369a1", dot: "#0ea5e9" };

  // Show the ticket subject as the user's first message bubble instead of
  // a hardcoded AI greeting — the subject IS the user's issue description.
  const currentUserId = (user as any)?.id || (user as any)?._id;
  const subjectMsg = !loading && ticket.subject
    ? {
        _id: `subject-${ticket._id}`,
        senderRole: "buyer" as const,
        senderId: currentUserId,
        senderName: ticket.userName || (user as any)?.name || "You",
        message: ticket.subject,
        createdAt: ticket.createdAt || new Date().toISOString(),
      }
    : null;

  if (loading) {
    return (
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", height: "100%", gap: 12 }}>
        <div style={{ width: 28, height: 28, borderRadius: "50%", border: "2.5px solid #e2e8f0", borderTopColor: "#1a1a2e", animation: "cwSpin 0.7s linear infinite" }} />
        <p style={{ fontSize: 12, color: "#94a3b8" }}>Loading conversation...</p>
        <style>{`@keyframes cwSpin { to { transform: rotate(360deg); } }`}</style>
      </div>
    );
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", height: "100%" }}>

      {/* Status bar */}
      <div style={{ padding: "7px 14px", display: "flex", alignItems: "center", gap: 6, fontSize: 12, flexShrink: 0, borderBottom: `1px solid ${statusColor.border}`, background: statusColor.bg, color: statusColor.text }}>
        <span style={{ width: 7, height: 7, borderRadius: "50%", background: statusColor.dot, flexShrink: 0 }} />
        <span style={{ flex: 1 }}>{statusLabel}</span>
        {!isClosed && (
          <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
            <button
              type="button"
              onClick={handleToggleAi}
              style={{
                padding: "3px 9px",
                fontSize: 11,
                fontWeight: 700,
                borderRadius: 8,
                border: aiDisabled ? "1px solid #cbd5e1" : "1px solid #c084fc",
                background: aiDisabled ? "#f8fafc" : "#faf5ff",
                color: aiDisabled ? "#64748b" : "#7e22ce",
                cursor: "pointer",
              }}
            >
              {aiDisabled ? "🤖 Enable AI" : "🤖 Disable AI"}
            </button>

            <button
              onClick={() => setShowEndConfirm(true)}
              style={{ padding: "3px 9px", fontSize: 11, fontWeight: 700, borderRadius: 8, border: "1px solid #fca5a5", background: "#fff1f2", color: "#dc2626", cursor: "pointer" }}
            >
              End Chat
            </button>
          </div>
        )}
      </div>

      {/* End-chat confirmation */}
      {showEndConfirm && (
        <div style={{ margin: "10px 14px 0", background: "#fff1f2", border: "1px solid #fecaca", borderRadius: 12, padding: "12px 14px" }}>
          <p style={{ margin: "0 0 10px", fontSize: 13, fontWeight: 700, color: "#991b1b" }}>End this chat?</p>
          <p style={{ margin: "0 0 12px", fontSize: 12, color: "#b91c1c" }}>The ticket will be closed and no further messages can be sent.</p>
          <div style={{ display: "flex", gap: 8 }}>
            <button
              onClick={handleEndChat}
              disabled={endingChat}
              style={{ flex: 1, padding: "8px", borderRadius: 8, border: "none", background: "#dc2626", color: "#fff", fontSize: 12, fontWeight: 700, cursor: endingChat ? "not-allowed" : "pointer" }}
            >
              {endingChat ? "Closing..." : "Yes, End Chat"}
            </button>
            <button
              onClick={() => setShowEndConfirm(false)}
              style={{ flex: 1, padding: "8px", borderRadius: 8, border: "1px solid #e2e8f0", background: "#fff", color: "#475569", fontSize: 12, fontWeight: 600, cursor: "pointer" }}
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Messages */}
      <div style={{ flex: 1, overflowY: "auto", padding: "12px 14px" }}>

        {/* Ticket subject shown as user's first message — replaces the hardcoded AI greeting */}
        {subjectMsg && (
          <MessageBubble
            message={subjectMsg}
            currentUserId={currentUserId}
          />
        )}

        {messages.map((msg: any) => (
          <MessageBubble key={msg._id} message={msg} currentUserId={currentUserId} />
        ))}

        {/* Booking card */}
        {bookingCard && (
          <div style={{ background: "#fff", border: "1.5px solid #e2e8f0", borderRadius: 14, padding: "12px 14px", margin: "4px 0 8px", boxShadow: "0 1px 6px rgba(0,0,0,0.06)" }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 10 }}>
              <p style={{ fontSize: 12, fontWeight: 700, color: "#0f172a", margin: 0 }}>Your Recent Bookings</p>
              <button onClick={() => setBookingCard(null)} style={{ fontSize: 10, color: "#94a3b8", background: "none", border: "none", cursor: "pointer", padding: 0 }}>×</button>
            </div>
            {bookingCard.map((b: any, i: number) => {
              const space  = b.parkingSpace?.name || "Parking Spot";
              const city   = b.parkingSpace?.city ? ` · ${b.parkingSpace.city}` : "";
              const date   = b.startTime ? new Date(b.startTime).toLocaleDateString("en-IN") : "-";
              const amount = b.totalAmount ?? b.pricePerHour ?? "-";
              return (
                <div key={i} style={{ padding: "8px 10px", background: "#f8fafc", borderRadius: 8, marginBottom: 6 }}>
                  <p style={{ fontSize: 12, fontWeight: 700, color: "#0f172a", margin: "0 0 2px" }}>{space}{city}</p>
                  <p style={{ fontSize: 11, color: "#64748b", margin: 0 }}>{date} · ₹{amount} · Payment: {b.paymentStatus || "-"}</p>
                </div>
              );
            })}
          </div>
        )}

        {/* Typing indicator */}
        {typingUsers.length > 0 && (
          <div style={{ display: "flex", alignItems: "flex-end", gap: 8, marginBottom: 8 }}>
            <div style={{ background: "#fff", border: "1px solid #f1f5f9", borderRadius: "18px 18px 18px 4px", padding: "10px 14px", display: "flex", gap: 4, alignItems: "center", boxShadow: "0 1px 4px rgba(0,0,0,0.06)" }}>
              {[0, 160, 320].map((d) => (
                <span key={d} style={{ width: 6, height: 6, borderRadius: "50%", background: "#94a3b8", display: "inline-block", animation: `cwDot 0.9s ${d}ms infinite` }} />
              ))}
            </div>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Chat Ended banner */}
      {isClosed && (
        <div style={{ margin: "0 12px 10px", padding: "12px 16px", background: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: 12, textAlign: "center" }}>
          <p style={{ margin: 0, fontSize: 13, fontWeight: 700, color: "#64748b" }}>Chat Ended</p>
          <p style={{ margin: "4px 0 0", fontSize: 11, color: "#94a3b8" }}>This ticket is closed. No further messages can be sent.</p>
        </div>
      )}

      {/* Call banner — visible once conversation has 6+ messages or a human joined */}
      {!callState && canRequestCall && !isClosed && (
        <div style={{ margin: "0 12px 10px", background: "#f0fdf4", border: "1px solid #bbf7d0", borderRadius: 12, padding: "10px 14px", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
          <div>
            <p style={{ fontSize: 12, fontWeight: 700, color: "#166534", margin: 0 }}>Need to speak with someone?</p>
            <p style={{ fontSize: 11, color: "#166534", margin: "2px 0 0" }}>Request a call via our support line</p>
          </div>
          <button
            onClick={handleCall}
            style={{ display: "flex", alignItems: "center", gap: 6, background: "#16a34a", color: "#fff", border: "none", borderRadius: 8, padding: "7px 14px", fontSize: 12, fontWeight: 700, cursor: "pointer" }}
          >
            <PhoneIcon /> Request a call
          </button>
        </div>
      )}

      {callState && callState !== "loading" && (
        <div style={{ margin: "0 12px 10px", padding: "10px 14px", borderRadius: 12, fontSize: 12, fontWeight: 600, textAlign: "center", background: callState === "success" ? "#f0fdf4" : "#fef2f2", color: callState === "success" ? "#166534" : "#dc2626", border: `1px solid ${callState === "success" ? "#bbf7d0" : "#fecaca"}` }}>
          {callState === "success" ? (callMessage || "Call initiated.") : "Couldn't initiate call."}
          {callState === "error" && callMessage && <div style={{ marginTop: 4, fontSize: 11, fontWeight: 500 }}>{callMessage}</div>}
        </div>
      )}

      {/* Input area — hidden when closed */}
      {!isClosed && (
        <div style={{ borderTop: "1px solid #f1f5f9", background: "#fff", padding: "10px 12px 14px", flexShrink: 0 }}>
          <div style={{ display: "flex", gap: 8, alignItems: "flex-end" }}>
            <textarea
              value={input}
              onChange={(e: ChangeEvent<HTMLTextAreaElement>) => { setInput(e.target.value); handleInputChange(); }}
              onKeyDown={handleKey}
              placeholder={agentAssigned ? ("Message " + (ticket.assignedAgent?.agentName || "Agent") + "...") : "Type your message..."}
              rows={1}
              disabled={!isConnected && !sending}
              style={{
                flex: 1, border: "1.5px solid #e2e8f0", borderRadius: 12, padding: "8px 12px",
                fontSize: 13, color: "#1e293b", background: "#f8fafc", outline: "none", resize: "none",
                fontFamily: "inherit", lineHeight: 1.5, minHeight: 38, maxHeight: 96,
                height: Math.min(96, Math.max(38, (input.match(/\n/g) || []).length * 20 + 38)) + "px",
                transition: "border-color 0.15s",
              }}
              onFocus={(e) => (e.target.style.borderColor = "#1a1a2e")}
              onBlur={(e) => (e.target.style.borderColor = "#e2e8f0")}
            />
            <button
              onClick={() => handleSend()}
              disabled={!input.trim() || sending}
              style={{
                width: 38, height: 38, borderRadius: 10, border: "none", flexShrink: 0,
                background: !input.trim() || sending ? "#e2e8f0" : "linear-gradient(135deg,#1a1a2e,#0f3460)",
                color: !input.trim() || sending ? "#94a3b8" : "#fff",
                cursor: !input.trim() || sending ? "not-allowed" : "pointer",
                display: "flex", alignItems: "center", justifyContent: "center",
              }}
            >
              {sending
                ? <span style={{ width: 12, height: 12, borderRadius: "50%", border: "2px solid #94a3b8", borderTopColor: "#475569", animation: "cwSpin 0.7s linear infinite" }} />
                : <SendIcon />}
            </button>
          </div>
          <p style={{ textAlign: "center", fontSize: 10, color: "#94a3b8", marginTop: 6 }}>
            Enter to Send · Shift+Enter New line
          </p>
        </div>
      )}

      <style>{`
        @keyframes cwSpin { to { transform: rotate(360deg); } }
        @keyframes cwDot { 0%,80%,100% { transform:translateY(0); } 40% { transform:translateY(-5px); } }
      `}</style>
    </div>
  );
};

export default ChatWindow;
