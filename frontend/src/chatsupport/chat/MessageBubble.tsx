import React, { ReactNode } from "react";
import { format } from "date-fns";

interface Message {
  _id?: string;
  senderId?: string;
  senderRole: "buyer" | "seller" | "ai" | "agent" | "captain" | "system";
  senderName?: string;
  message: string;
  createdAt?: string | Date;
  readBy?: string[];   // populated by backend — IDs of users who have read this message
}

// state: "sending" | "sent" | "seen"
const MsgTick = ({ state = "sent" }: { state?: string }) => {
  const c = state === "seen" ? "#53bdeb" : "#8696a0";
  if (state === "sending") {
    return (
      <svg width="12" height="9" viewBox="0 0 12 9" fill="none" style={{ flexShrink: 0 }}>
        <path d="M1 4.5L4 7.5L11 1" stroke={c} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }
  return (
    <svg width="18" height="9" viewBox="0 0 18 9" fill="none" style={{ flexShrink: 0 }}>
      <path d="M1 4.5L4 7.5L11 1"  stroke={c} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M7 4.5L10 7.5L17 1" stroke={c} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
};

interface MessageBubbleProps {
  message: Message;
  currentUserId?: string;
}

const parseText = (text: string): ReactNode => {
  if (!text) return null;
  return text.split("\n").map((line, i, arr) => {
    const parts = line.split(/\*([^*]+)\*/g);
    return (
      <span key={i}>
        {parts.map((part, j) =>
          j % 2 === 1 ? <strong key={j}>{part}</strong> : <React.Fragment key={j}>{part}</React.Fragment>
        )}
        {i < arr.length - 1 && <br />}
      </span>
    );
  });
};

const time = (createdAt?: string | Date) => {
  try { return format(new Date(createdAt || Date.now()), "HH:mm"); }
  catch { return ""; }
};

const MessageBubble: React.FC<MessageBubbleProps> = ({ message, currentUserId }) => {
  const isOwn = message.senderId?.toString() === currentUserId?.toString();
  const role = message.senderRole;

  // ── System ─────────────────────────────────────────────────────────────────
  if (role === "system") {
    return (
      <div style={{ display: "flex", justifyContent: "center", margin: "8px 0" }}>
        <div style={{
          background: "#fffbeb", border: "1px solid #fde68a",
          color: "#92400e", fontSize: 12, padding: "6px 14px",
          borderRadius: 20, maxWidth: "85%", textAlign: "center",
        }}>
          ℹ️ {message.message}
        </div>
      </div>
    );
  }

  // ── AI ─────────────────────────────────────────────────────────────────────
  if (role === "ai") {
    return (
      <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 4, marginBottom: 12 }}>
        <span style={{
          fontSize: 11, fontWeight: 700, color: "#7c3aed",
          background: "#ede9fe", padding: "2px 8px", borderRadius: 10,
        }}>🤖 AI</span>
        <div style={{
          maxWidth: "88%", background: "linear-gradient(135deg,#f5f3ff,#ede9fe)",
          border: "1px solid #ddd6fe", borderRadius: "18px 18px 18px 4px",
          padding: "10px 14px", fontSize: 13, color: "#1e1b4b", lineHeight: 1.55,
          boxShadow: "0 1px 4px rgba(0,0,0,0.06)",
        }}>
          {parseText(message.message)}
        </div>
        <span style={{ fontSize: 11, color: "#94a3b8", paddingLeft: 4 }}>{time(message.createdAt)}</span>
      </div>
    );
  }

  // ── Seller (parking host) — shown from the left side like an agent ──────────
  if (role === "seller" && !isOwn) {
    return (
      <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 4, marginBottom: 12 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 6, paddingLeft: 4 }}>
          <span style={{ fontSize: 11, fontWeight: 700, color: "#059669", background: "#d1fae5", padding: "2px 8px", borderRadius: 10 }}>
            🏪 Host
          </span>
          {message.senderName && (
            <span style={{ fontSize: 11, color: "#64748b" }}>{message.senderName}</span>
          )}
        </div>
        <div style={{
          maxWidth: "88%", background: "#f0fdf4",
          border: "1px solid #bbf7d0", borderRadius: "18px 18px 18px 4px",
          padding: "10px 14px", fontSize: 13, color: "#1e293b", lineHeight: 1.55,
          boxShadow: "0 1px 4px rgba(0,0,0,0.06)",
        }}>
          {parseText(message.message)}
        </div>
        <span style={{ fontSize: 11, color: "#94a3b8", paddingLeft: 4 }}>{time(message.createdAt)}</span>
      </div>
    );
  }

  // ── Agent ──────────────────────────────────────────────────────────────────
  if (role === "agent" && !isOwn) {
    return (
      <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 4, marginBottom: 12 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 6, paddingLeft: 4 }}>
          <span style={{
            fontSize: 11, fontWeight: 700, color: "#1d4ed8",
            background: "#dbeafe", padding: "2px 8px", borderRadius: 10,
          }}>👨‍💼 Agent</span>
          {message.senderName && (
            <span style={{ fontSize: 11, color: "#64748b" }}>{message.senderName}</span>
          )}
        </div>
        <div style={{
          maxWidth: "88%", background: "#fff",
          border: "1px solid #e2e8f0", borderRadius: "18px 18px 18px 4px",
          padding: "10px 14px", fontSize: 13, color: "#1e293b", lineHeight: 1.55,
          boxShadow: "0 1px 4px rgba(0,0,0,0.06)",
        }}>
          {parseText(message.message)}
        </div>
        <span style={{ fontSize: 11, color: "#94a3b8", paddingLeft: 4 }}>{time(message.createdAt)}</span>
      </div>
    );
  }

  // ── Captain ────────────────────────────────────────────────────────────────
  if (role === "captain" && !isOwn) {
    return (
      <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 4, marginBottom: 12 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 6, paddingLeft: 4 }}>
          <span style={{
            fontSize: 11, fontWeight: 700, color: "#0f766e",
            background: "#ccfbf1", padding: "2px 8px", borderRadius: 10,
          }}>🛡️ Captain</span>
          {message.senderName && (
            <span style={{ fontSize: 11, color: "#64748b" }}>{message.senderName}</span>
          )}
        </div>
        <div style={{
          maxWidth: "88%", background: "#f0fdf4",
          border: "1px solid #99f6e4", borderRadius: "18px 18px 18px 4px",
          padding: "10px 14px", fontSize: 13, color: "#1e293b", lineHeight: 1.55,
          boxShadow: "0 1px 4px rgba(0,0,0,0.06)",
        }}>
          {parseText(message.message)}
        </div>
        <span style={{ fontSize: 11, color: "#94a3b8", paddingLeft: 4 }}>{time(message.createdAt)}</span>
      </div>
    );
  }

  // ── Own (user/buyer) — right-aligned dark bubble with tick ────────────────
  const isOpt   = String(message._id || "").startsWith("opt-");
  const readBy  = message.readBy || [];
  // "seen" if anyone other than the sender has read it (captain/agent)
  const seenByOther = !isOpt && readBy.some(id => String(id) !== String(message.senderId) && String(id) !== currentUserId);
  const tickState   = isOpt ? "sending" : (seenByOther ? "seen" : "sent");

  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 4, marginBottom: 12 }}>
      <div style={{
        maxWidth: "80%",
        background: "linear-gradient(135deg,#1a1a2e,#0f3460)",
        borderRadius: "18px 18px 4px 18px",
        padding: "10px 14px 8px", fontSize: 13, color: "#fff", lineHeight: 1.55,
        boxShadow: "0 2px 8px rgba(15,52,96,0.25)",
      }}>
        {parseText(message.message)}
        <div style={{ display: "flex", justifyContent: "flex-end", alignItems: "center", gap: 4, marginTop: 3 }}>
          <span style={{ fontSize: 10, color: "rgba(255,255,255,0.6)" }}>{time(message.createdAt)}</span>
          <MsgTick state={tickState} />
        </div>
      </div>
    </div>
  );
};

export default MessageBubble;
