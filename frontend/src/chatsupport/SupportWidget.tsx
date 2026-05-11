import React, { useEffect, useRef, useState } from "react";
import { useSupport } from "./context/SupportContext";
import CreateTicket from "./ticket/CreateTicket";
import ChatWindow from "./chat/ChatWindow";
import { useAuth } from "../context/AuthContext";
import { supportSessionApi } from "./services/api";

type View = "home" | "bot" | "create" | "chat";

interface BotMsg {
  id: number;
  from: "bot" | "user";
  text: string;
}

interface Ticket {
  _id: string;
  subject: string;
  status: "open" | "pending" | "resolved" | "closed";
  assignedAgent?: { agentId?: string; agentName?: string };
}

const CloseIcon = () => (
  <svg width="18" height="18" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
  </svg>
);

const BackIcon = () => (
  <svg width="17" height="17" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
  </svg>
);

const SendIcon = () => (
  <svg width="15" height="15" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M6 12L3.269 3.126A59.768 59.768 0 0121.485 12 59.77 59.77 0 013.27 20.876L5.999 12zm0 0h7.5" />
  </svg>
);

const BotIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M8 10h.01M12 10h.01M16 10h.01M9 16H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-5l-5 5v-5z" />
  </svg>
);

const TicketIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M15 5v2m0 4v2m0 4v2M5 5a2 2 0 00-2 2v3a2 2 0 110 4v3a2 2 0 002 2h14a2 2 0 002-2v-3a2 2 0 110-4V7a2 2 0 00-2-2H5z" />
  </svg>
);

const PhoneIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 6.75c0 8.284 6.716 15 15 15h2.25a2.25 2.25 0 002.25-2.25v-1.372c0-.516-.351-.966-.852-1.091l-4.423-1.106c-.44-.11-.902.055-1.173.417l-.97 1.293c-.282.376-.769.542-1.21.38a12.035 12.035 0 01-7.143-7.143c-.162-.441.004-.928.38-1.21l1.293-.97c.363-.271.527-.734.417-1.173L6.963 3.102a1.125 1.125 0 00-1.091-.852H4.5A2.25 2.25 0 002.25 4.5v2.25z" />
  </svg>
);

const QUICK_CHIPS = [
  "Payment failed",
  "Cancel my booking",
  "Parking access issue",
  "Refund status",
  "Talk to an agent",
];

const SupportWidget: React.FC = () => {
  const { isWidgetOpen, closeWidget, openTicket, tickets } = useSupport();
  const { isAuthenticated, user } = useAuth();

  const [view, setView] = useState<View>("home");
  const [ticket, setTicket] = useState<Ticket | null>(null);
  const [msgs, setMsgs] = useState<BotMsg[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [supportSessionId, setSupportSessionId] = useState<string | null>(null);
  const [canCreateTicket, setCanCreateTicket] = useState(false);
  const [ticketDraftSubject, setTicketDraftSubject] = useState("");

  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const openCount = tickets.filter((t) => t.status === "open").length;

  useEffect(() => {
    if (!isWidgetOpen) {
      setView("home");
      setMsgs([]);
      setInput("");
      setLoading(false);
      setTicket(null);
      setSupportSessionId(null);
      setCanCreateTicket(false);
      setTicketDraftSubject("");
    }
  }, [isWidgetOpen]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [msgs, loading]);

  useEffect(() => {
    if (view === "bot") {
      setTimeout(() => inputRef.current?.focus(), 150);
    }
  }, [view]);

  const ensureSupportSession = async () => {
    if (supportSessionId) return supportSessionId;
    const res = await supportSessionApi.create({ source: "widget" });
    setSupportSessionId(res.session._id);
    return res.session._id;
  };

  const startChat = async () => {
    setView("bot");
    if (msgs.length === 0) {
      const name = (user as any)?.name?.split(" ")[0] || "there";
      setMsgs([
        {
          id: 1,
          from: "bot",
          text: `Hi ${name}! I am your ParkYourVehicle support assistant.\n\nI will first try to solve your issue with AI support. If you are still not satisfied, you can create a support ticket and a live agent will continue from there.`,
        },
      ]);
    }
    try {
      await ensureSupportSession();
    } catch {
      // session creation errors are surfaced when sending the first message
    }
  };

  const sendMsg = async (text: string) => {
    if (!text.trim() || loading) return;

    setMsgs((prev) => [...prev, { id: Date.now(), from: "user", text: text.trim() }]);
    setInput("");
    setLoading(true);

    try {
      const sessionId = await ensureSupportSession();
      const res = await supportSessionApi.sendMessage(sessionId, text.trim());

      const nextMsgs: BotMsg[] = [];
      if (res.aiMessage?.message) {
        nextMsgs.push({ id: Date.now() + 1, from: "bot", text: res.aiMessage.message });
      }
      if (res.systemMessage?.message) {
        nextMsgs.push({ id: Date.now() + 2, from: "bot", text: res.systemMessage.message });
      }

      if (nextMsgs.length > 0) {
        setMsgs((prev) => [...prev, ...nextMsgs]);
      }

      setCanCreateTicket(!!res.showTicketOption);
      setTicketDraftSubject((res.suggestedSubject || text.trim()).slice(0, 160));
    } catch (error: any) {
      setMsgs((prev) => [
        ...prev,
        {
          id: Date.now() + 1,
          from: "bot",
          text: error?.error || error?.message || "Connection issue. Please try again.",
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const moveToTicketStep = () => {
    if (!isAuthenticated) {
      setMsgs((prev) => [
        ...prev,
        {
          id: Date.now(),
          from: "bot",
          text: "Please log in first to create a support ticket and connect with a live agent.",
        },
      ]);
      return;
    }
    setView("create");
  };

  const handleTicketCreated = (createdTicket: Ticket) => {
    setTicket(createdTicket);
    openTicket(createdTicket as any);
    setView("chat");
  };

  if (!isWidgetOpen) return null;

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 9999,
        display: "flex",
        alignItems: "flex-end",
        justifyContent: "flex-end",
        pointerEvents: "none",
      }}
    >
      <div
        onClick={() => closeWidget()}
        style={{
          position: "absolute",
          inset: 0,
          background: "rgba(0,0,0,0.4)",
          pointerEvents: "all",
        }}
        className="sw-backdrop"
      />

      <div
        style={{
          position: "relative",
          width: "100%",
          maxWidth: 420,
          height: "min(90vh, 660px)",
          display: "flex",
          flexDirection: "column",
          borderRadius: "20px 20px 0 0",
          overflow: "hidden",
          boxShadow: "0 -8px 60px rgba(0,0,0,0.3)",
          pointerEvents: "all",
          animation: "swUp 0.28s cubic-bezier(.32,1,.56,1) both",
          background: "#ffffff",
        }}
        className="sw-panel"
      >
        <div
          style={{
            background: "linear-gradient(135deg, #1a1a2e 0%, #16213e 50%, #0f3460 100%)",
            padding: "18px 18px 16px",
            flexShrink: 0,
            position: "relative",
            overflow: "hidden",
          }}
        >
          <div style={{ position: "absolute", top: -30, right: -20, width: 120, height: 120, borderRadius: "50%", background: "rgba(255,255,255,0.04)" }} />
          <div style={{ position: "absolute", bottom: -20, left: 40, width: 70, height: 70, borderRadius: "50%", background: "rgba(220,38,38,0.15)" }} />

          <div style={{ position: "relative", display: "flex", alignItems: "center", gap: 12 }}>
            {view !== "home" && (
              <button
                onClick={() => {
                  if (view === "bot") setView("home");
                  else if (view === "create") setView("bot");
                  else if (view === "chat") {
                    setView("home");
                    setTicket(null);
                  }
                }}
                style={{
                  background: "rgba(255,255,255,0.1)",
                  border: "1px solid rgba(255,255,255,0.15)",
                  borderRadius: 10,
                  width: 34,
                  height: 34,
                  cursor: "pointer",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  color: "#fff",
                  flexShrink: 0,
                }}
              >
                <BackIcon />
              </button>
            )}

            <div style={{ flex: 1 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <div
                  style={{
                    width: 34,
                    height: 34,
                    borderRadius: 10,
                    background: "linear-gradient(135deg,#DC2626,#991B1B)",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    fontSize: 16,
                    flexShrink: 0,
                  }}
                >
                  P
                </div>
                <div>
                  <div style={{ color: "#fff", fontWeight: 800, fontSize: 15, letterSpacing: "-0.02em" }}>
                    {view === "home" ? "ParkYourVehicle Support" : view === "bot" ? "AI Assistant" : view === "create" ? "Create Ticket" : "Live Support Chat"}
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: 5, marginTop: 2 }}>
                    <span style={{ width: 6, height: 6, borderRadius: "50%", background: "#4ade80", display: "inline-block", animation: "swBlink 1.8s infinite" }} />
                    <span style={{ color: "rgba(255,255,255,0.55)", fontSize: 11 }}>
                      {view === "chat" && ticket ? `Ticket #${ticket._id.slice(-6).toUpperCase()}` : "AI first, agent after ticket"}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            <button
              onClick={() => closeWidget()}
              style={{
                background: "rgba(255,255,255,0.1)",
                border: "1px solid rgba(255,255,255,0.15)",
                borderRadius: 10,
                width: 34,
                height: 34,
                cursor: "pointer",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                color: "#fff",
                flexShrink: 0,
              }}
            >
              <CloseIcon />
            </button>
          </div>
        </div>

        {view === "home" && (
          <div style={{ flex: 1, overflowY: "auto", background: "#f8fafc" }}>
            <div
              style={{
                background: "linear-gradient(180deg, #f0f4ff 0%, #f8fafc 100%)",
                padding: "24px 20px 20px",
                borderBottom: "1px solid #e2e8f0",
              }}
            >
              <p style={{ fontSize: 22, fontWeight: 800, color: "#0f172a", letterSpacing: "-0.03em", lineHeight: 1.2 }}>
                How can we help you?
              </p>
              <p style={{ fontSize: 13, color: "#64748b", marginTop: 6, lineHeight: 1.5 }}>
                Start with AI support. If the issue is still unresolved, create a ticket and a live agent will take over.
              </p>
              {openCount > 0 && (
                <div
                  style={{
                    marginTop: 12,
                    padding: "8px 12px",
                    background: "#fff7ed",
                    border: "1px solid #fed7aa",
                    borderRadius: 10,
                    fontSize: 12,
                    color: "#92400e",
                    fontWeight: 600,
                  }}
                >
                  You have {openCount} open ticket{openCount > 1 ? "s" : ""}
                </div>
              )}
            </div>

            <div style={{ padding: "16px 16px 8px", display: "flex", flexDirection: "column", gap: 10 }}>
              <button
                onClick={() => { void startChat(); }}
                style={{
                  background: "#fff",
                  border: "1.5px solid #e2e8f0",
                  borderRadius: 14,
                  padding: "16px",
                  cursor: "pointer",
                  display: "flex",
                  alignItems: "center",
                  gap: 14,
                  textAlign: "left",
                  boxShadow: "0 1px 6px rgba(0,0,0,0.05)",
                }}
              >
                <div
                  style={{
                    width: 46,
                    height: 46,
                    borderRadius: 12,
                    background: "linear-gradient(135deg,#1a1a2e,#0f3460)",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    color: "#fff",
                    flexShrink: 0,
                  }}
                >
                  <BotIcon />
                </div>
                <div>
                  <div style={{ fontSize: 14, fontWeight: 700, color: "#0f172a" }}>Chat with AI Assistant</div>
                  <div style={{ fontSize: 12, color: "#64748b", marginTop: 3, lineHeight: 1.4 }}>
                    Get instant answers first from your saved booking and support data
                  </div>
                </div>
                <div style={{ marginLeft: "auto", color: "#94a3b8", flexShrink: 0 }}>›</div>
              </button>

              {isAuthenticated ? (
                <button
                  onClick={() => setView("create")}
                  style={{
                    background: "#fff",
                    border: "1.5px solid #e2e8f0",
                    borderRadius: 14,
                    padding: "16px",
                    cursor: "pointer",
                    display: "flex",
                    alignItems: "center",
                    gap: 14,
                    textAlign: "left",
                    boxShadow: "0 1px 6px rgba(0,0,0,0.05)",
                  }}
                >
                  <div
                    style={{
                      width: 46,
                      height: 46,
                      borderRadius: 12,
                      background: "linear-gradient(135deg,#DC2626,#991B1B)",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      color: "#fff",
                      flexShrink: 0,
                    }}
                  >
                    <TicketIcon />
                  </div>
                  <div>
                    <div style={{ fontSize: 14, fontWeight: 700, color: "#0f172a" }}>Create Support Ticket</div>
                    <div style={{ fontSize: 12, color: "#64748b", marginTop: 3, lineHeight: 1.4 }}>
                      Use this when AI support does not fully resolve your issue
                    </div>
                  </div>
                  <div style={{ marginLeft: "auto", color: "#94a3b8", flexShrink: 0 }}>›</div>
                </button>
              ) : (
                <div
                  style={{
                    background: "#f8fafc",
                    border: "1.5px dashed #e2e8f0",
                    borderRadius: 14,
                    padding: "14px 16px",
                    fontSize: 13,
                    color: "#64748b",
                    textAlign: "center",
                  }}
                >
                  Log in to create tickets and continue to live-agent support
                </div>
              )}
            </div>

            <div style={{ padding: "4px 16px 20px" }}>
              <p style={{ fontSize: 11, fontWeight: 700, color: "#94a3b8", letterSpacing: "0.08em", textTransform: "uppercase", marginBottom: 10 }}>
                Common questions
              </p>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                {QUICK_CHIPS.map((q) => (
                  <button
                    key={q}
                    onClick={async () => {
                      await startChat();
                      setTimeout(() => { void sendMsg(q); }, 300);
                    }}
                    style={{
                      background: "#fff",
                      border: "1px solid #e2e8f0",
                      borderRadius: 20,
                      padding: "6px 14px",
                      fontSize: 12,
                      fontWeight: 600,
                      color: "#374151",
                      cursor: "pointer",
                    }}
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>

            <div
              style={{
                margin: "0 16px 16px",
                background: "linear-gradient(135deg,#1a1a2e,#0f3460)",
                borderRadius: 14,
                padding: "14px 16px",
                display: "flex",
                alignItems: "center",
                gap: 12,
              }}
            >
              <PhoneIcon />
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 13, fontWeight: 700, color: "#fff" }}>Need a live agent?</div>
                <div style={{ fontSize: 11, color: "rgba(255,255,255,0.55)", marginTop: 2 }}>
                  AI first, then ticket, then masked call through Exotel if still unresolved
                </div>
              </div>
            </div>
          </div>
        )}

        {view === "bot" && (
          <>
            <div style={{ flex: 1, overflowY: "auto", padding: "14px", display: "flex", flexDirection: "column", gap: 12, background: "#f8fafc" }}>
              {msgs.map((m) => (
                <div key={m.id} style={{ display: "flex", flexDirection: m.from === "user" ? "row-reverse" : "row", alignItems: "flex-end", gap: 8 }}>
                  {m.from === "bot" && (
                    <div style={{ width: 30, height: 30, borderRadius: "50%", background: "linear-gradient(135deg,#1a1a2e,#0f3460)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 13, color: "#fff", flexShrink: 0 }}>P</div>
                  )}
                  <div
                    style={{
                      maxWidth: "76%",
                      background: m.from === "user" ? "linear-gradient(135deg,#DC2626,#991B1B)" : "#fff",
                      color: m.from === "user" ? "#fff" : "#1e293b",
                      borderRadius: m.from === "user" ? "18px 18px 4px 18px" : "18px 18px 18px 4px",
                      padding: "10px 14px",
                      fontSize: 13,
                      lineHeight: 1.55,
                      boxShadow: "0 1px 4px rgba(0,0,0,0.08)",
                      border: m.from === "bot" ? "1px solid #f1f5f9" : "none",
                      whiteSpace: "pre-wrap",
                      wordBreak: "break-word",
                    }}
                  >
                    {m.text}
                  </div>
                </div>
              ))}

              {loading && (
                <div style={{ display: "flex", alignItems: "flex-end", gap: 8 }}>
                  <div style={{ width: 30, height: 30, borderRadius: "50%", background: "linear-gradient(135deg,#1a1a2e,#0f3460)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 13, color: "#fff" }}>P</div>
                  <div style={{ background: "#fff", borderRadius: "18px 18px 18px 4px", padding: "10px 16px", boxShadow: "0 1px 4px rgba(0,0,0,0.08)", border: "1px solid #f1f5f9", display: "flex", gap: 5, alignItems: "center" }}>
                    {[0, 160, 320].map((d) => (
                      <span key={d} style={{ width: 7, height: 7, borderRadius: "50%", background: "#DC2626", display: "inline-block", animation: `swDot 0.9s ${d}ms infinite` }} />
                    ))}
                  </div>
                </div>
              )}

              {canCreateTicket && !loading && (
                <div
                  style={{
                    background: "#fff",
                    border: "1.5px solid #e2e8f0",
                    borderRadius: 14,
                    padding: "14px",
                    boxShadow: "0 2px 8px rgba(0,0,0,0.06)",
                  }}
                >
                  <p style={{ fontSize: 12, fontWeight: 700, color: "#0f172a", marginBottom: 6 }}>
                    Still not satisfied?
                  </p>
                  <p style={{ fontSize: 11, color: "#64748b", lineHeight: 1.5, marginBottom: 10 }}>
                    Create a ticket to continue this exact conversation with a live support agent.
                  </p>
                  <button
                    onClick={moveToTicketStep}
                    style={{
                      width: "100%",
                      background: "linear-gradient(135deg,#DC2626,#991B1B)",
                      color: "#fff",
                      border: "none",
                      borderRadius: 10,
                      padding: "10px 12px",
                      fontSize: 12,
                      fontWeight: 700,
                      cursor: "pointer",
                    }}
                  >
                    Create Ticket
                  </button>
                </div>
              )}

              <div ref={endRef} />
            </div>

            {msgs.length <= 1 && (
              <div style={{ padding: "8px 12px 0", background: "#f8fafc", display: "flex", gap: 6, flexWrap: "wrap" }}>
                {QUICK_CHIPS.map((q) => (
                  <button
                    key={q}
                    onClick={() => { void sendMsg(q); }}
                    style={{
                      background: "#fff",
                      border: "1px solid #e2e8f0",
                      borderRadius: 20,
                      padding: "5px 12px",
                      fontSize: 11,
                      fontWeight: 600,
                      color: "#374151",
                      cursor: "pointer",
                    }}
                  >
                    {q}
                  </button>
                ))}
              </div>
            )}

            <div style={{ padding: "10px 12px 14px", background: "#fff", borderTop: "1px solid #f1f5f9", flexShrink: 0 }}>
              <div
                style={{
                  display: "flex",
                  gap: 8,
                  alignItems: "center",
                  background: "#f8fafc",
                  borderRadius: 14,
                  border: "1.5px solid #e2e8f0",
                  padding: "4px 4px 4px 14px",
                }}
              >
                <input
                  ref={inputRef}
                  type="text"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter") void sendMsg(input); }}
                  placeholder="Type your question..."
                  disabled={loading}
                  style={{ flex: 1, border: "none", background: "transparent", outline: "none", fontSize: 13, color: "#1e293b", padding: "8px 0" }}
                />
                <button
                  onClick={() => { void sendMsg(input); }}
                  disabled={loading || !input.trim()}
                  style={{
                    width: 36,
                    height: 36,
                    borderRadius: 10,
                    border: "none",
                    flexShrink: 0,
                    background: loading || !input.trim() ? "#e2e8f0" : "linear-gradient(135deg,#DC2626,#991B1B)",
                    color: loading || !input.trim() ? "#94a3b8" : "#fff",
                    cursor: loading || !input.trim() ? "not-allowed" : "pointer",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <SendIcon />
                </button>
              </div>
              <p style={{ fontSize: 10, color: "#94a3b8", marginTop: 6 }}>
                Your AI chat is being saved. Ticket creation appears only when you need escalation.
              </p>
            </div>
          </>
        )}

        {view === "create" && (
          <div style={{ flex: 1, overflow: "hidden", display: "flex", flexDirection: "column" }}>
            <div style={{ padding: "10px 16px", background: "#f0fdf4", borderBottom: "1px solid #bbf7d0", flexShrink: 0 }}>
              <p style={{ fontSize: 12, color: "#166534", fontWeight: 600 }}>
                Describe the unresolved issue. Your AI conversation will continue inside the ticket for the live agent.
              </p>
            </div>
            <div style={{ flex: 1, overflow: "auto" }}>
              <CreateTicket
                initialSubject={ticketDraftSubject}
                supportSessionId={supportSessionId}
                onCreated={(createdTicket) => handleTicketCreated(createdTicket as Ticket)}
              />
            </div>
          </div>
        )}

        {view === "chat" && ticket && (
          <div style={{ flex: 1, overflow: "hidden", display: "flex", flexDirection: "column" }}>
            <div style={{ padding: "8px 16px", background: "#f0fdf4", borderBottom: "1px solid #bbf7d0", flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "space-between" }}>
              <p style={{ fontSize: 12, color: "#166534", fontWeight: 600 }}>
                Ticket created. AI and the live agent will continue here. If still unresolved, use the masked Exotel call option in this ticket.
              </p>
            </div>
            <div style={{ flex: 1, overflow: "hidden" }}>
              <ChatWindow ticket={ticket} />
            </div>
          </div>
        )}
      </div>

      <style>{`
        @keyframes swUp {
          from { opacity: 0; transform: translateY(24px); }
          to   { opacity: 1; transform: translateY(0); }
        }
        @keyframes swBlink {
          0%, 100% { opacity: 1; } 50% { opacity: 0.3; }
        }
        @keyframes swDot {
          0%, 80%, 100% { transform: translateY(0); }
          40% { transform: translateY(-6px); }
        }
        @media (min-width: 480px) {
          .sw-panel {
            border-radius: 20px !important;
            margin-right: 24px !important;
            margin-bottom: 24px !important;
            height: min(86vh, 640px) !important;
            box-shadow: 0 20px 60px rgba(0,0,0,0.25) !important;
          }
          .sw-backdrop { display: none !important; }
        }
      `}</style>
    </div>
  );
};

export default SupportWidget;
