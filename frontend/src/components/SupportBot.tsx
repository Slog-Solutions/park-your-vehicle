
import React, { useState, useRef, useEffect } from "react";
import { useLocation } from "react-router-dom";
import { IoChatbubbleEllipsesOutline, IoSend, IoClose } from "react-icons/io5";
import ChatMessage, { Message } from "./ChatMessage";
import type { ChatUiAction } from "./ParkingInsightCard";
import { useAuth } from "../context/AuthContext";
import { useRole } from "../context/RoleContext";
import { getApiBaseUrl } from "../utils/authRefresh";
import { getChatUserLocation } from "../utils/geolocation";

const API_BASE_URL = getApiBaseUrl();

const SupportBot: React.FC = () => {
  const { user } = useAuth();
  const { role } = useRole();
  let location: any = null;
  try {
    // eslint-disable-next-line react-hooks/rules-of-hooks
    location = useLocation();
  } catch {
    /* ignore if outside Router context */
  }

  const isSuperOrAdmin = Boolean((user as any)?.isSuperAdmin || (user as any)?.isAdmin);
  const onCCRoute = Boolean(
    location?.pathname?.startsWith("/ccdashboard") ||
    location?.pathname?.startsWith("/customercaredashboard") ||
    location?.pathname?.startsWith("/customer/dashboard")
  );
  const hasAgentRole = Boolean(
    role === "customer_care" ||
    role === "customercare" ||
    (user as any)?.role === "customer_care" ||
    (user as any)?.role === "customercare" ||
    (!isSuperOrAdmin && (role === "customer" || (user as any)?.role === "customer"))
  );

  const isCustomerCare = onCCRoute || (hasAgentRole && !isSuperOrAdmin);

  // Completely remove floating AI widget for Customer Care Agent role
  if (isCustomerCare) {
    return null;
  }

  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [chatSessionId] = useState<string>(() => `sb_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const [isDark, setIsDark] = useState<boolean>(() => {
    return typeof document !== "undefined" && document.documentElement.classList.contains("dark");
  });

  useEffect(() => {
    if (typeof document === "undefined") return;
    const syncTheme = () => {
      setIsDark(document.documentElement.classList.contains("dark"));
    };
    const observer = new MutationObserver(syncTheme);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    return () => observer.disconnect();
  }, []);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };
  useEffect(scrollToBottom, [messages]);

  useEffect(() => {
    if (isOpen && messages.length === 0) {
      setMessages([
        {
          sender: "bot",
          text: "👋 Hello! I'm your CarParking AI Assistant. I'm here to help you with booking questions, registration, KYC verification, and app features. What can I help you with today?",
          timestamp: new Date(),
        },
      ]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  const handleSend = async (overrideText?: string, actionPayload?: ChatUiAction) => {
    const trimmed = (overrideText ?? input).trim();
    if (!trimmed || isLoading) return;

    const userMessage: Message = {
      sender: "user",
      text: trimmed,
      timestamp: new Date(),
    };
    const newMessages = [...messages, userMessage];
    setMessages(newMessages);
    if (!overrideText) setInput("");
    setIsLoading(true);

    try {
      const historyForApi = newMessages
        .slice(1)
        .filter(
          (msg) =>
            msg.text &&
            msg.text.trim() !== "" &&
            msg.text !== "⚠️ No response from AI" &&
            msg.text !== "\"Sorry, no response\"" // 🔥 remove this junk
        )
        .map((msg) => ({
          sender: msg.sender,
          text: msg.text,
        }));

      const token = localStorage.getItem("token");
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (token) headers.Authorization = `Bearer ${token}`;

      let userLocation: { lat: number; lng: number } | null = null;
      let locationError: string | null = null;
      if (/\b(near\s*me|nearby|around\s*me|closest|nearest|paas|nazdeek)\b/i.test(userMessage.text)) {
        const geo = await getChatUserLocation();
        userLocation = geo.coords;
        if (!geo.coords) locationError = geo.status;
      }

      const response = await fetch(`${API_BASE_URL}/support/chat`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          message: userMessage.text,
          history: historyForApi,
          sessionId: chatSessionId,
          ...(userLocation ? { location: userLocation } : {}),
          ...(locationError ? { locationError } : {}),
          ...(actionPayload ? { action: actionPayload } : {}),
        }),
      });

      const data = await response.json();

      setMessages((prev) => [
        ...prev,
        {
          sender: "bot",
          text: data?.response?.trim() || "⚠️ No response from AI",
          card: data?.card || null,
          timestamp: new Date(),
        },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          sender: "bot",
          text: "⚠️ Sorry, I'm having trouble connecting right now. Please try again in a moment or reach our support team at +91-9876543210.",
          timestamp: new Date(),
        },
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  return (
    <>
      {/* Floating Button */}
      <button
        onClick={() => setIsOpen((v) => !v)}
        aria-label={isOpen ? "Close chat" : "Open chat"}
        style={{
          position: "fixed",
          bottom: 25,
          right: 16,
          width: 52,
          height: 52,
          borderRadius: "50%",
          background: "linear-gradient(135deg, #E01E42 0%, #B91434 100%)",
          color: "#fff",
          border: "none",
          cursor: "pointer",
          boxShadow: "0 4px 20px rgba(224,30,66,0.45)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          zIndex: 1000,
          transition: "transform 0.2s, box-shadow 0.2s",
        }}
        onMouseEnter={(e) => {
          (e.currentTarget as HTMLButtonElement).style.transform = "scale(1.1)";
        }}
        onMouseLeave={(e) => {
          (e.currentTarget as HTMLButtonElement).style.transform = "scale(1)";
        }}
      >
        {/* Pulse ring */}
        {!isOpen && (
          <span
            style={{
              position: "absolute",
              inset: 0,
              borderRadius: "50%",
              border: "2px solid rgba(224,30,66,0.5)",
              animation: "pulse 2s infinite",
            }}
          />
        )}
        {/* Unread dot */}
        {!isOpen && (
          <span
            style={{
              position: "absolute",
              top: 2,
              right: 2,
              width: 10,
              height: 10,
              background: "#ef4444",
              borderRadius: "50%",
              border: "2px solid #fff",
            }}
          />
        )}
        {isOpen ? <IoClose size={22} /> : <IoChatbubbleEllipsesOutline size={22} />}
      </button>

      {/* Chat Window */}
      {isOpen && (
        <div
          style={{
            position: "fixed",
            /* Full screen on very small viewports, card-style on larger */
            bottom: 0,
            right: 0,
            left: 0,
            top: 0,
            zIndex: 999,
            display: "flex",
            alignItems: "flex-end",
            justifyContent: "flex-end",
            pointerEvents: "none",
          }}
        >
          <div
            style={{
              width: "100%",
              maxWidth: 400,
              /* Clamp height so it never overflows viewport */
              height: "min(92vh, 620px)",
              marginRight: 0,
              marginBottom: 0,
              background: isDark ? "#0f172a" : "#f8fafc",
              border: isDark ? "1px solid #334155" : "none",
              borderRadius: "20px 20px 0 0",
              boxShadow: isDark ? "0 -4px 40px rgba(0,0,0,0.5)" : "0 -4px 40px rgba(0,0,0,0.13)",
              display: "flex",
              flexDirection: "column",
              overflow: "hidden",
              pointerEvents: "all",
              animation: "slideUp 0.28s cubic-bezier(.4,0,.2,1) both",
              /* On wider screens, show as floating card */
            }}
            className="chat-window"
          >
            {/* ── Header ── */}
            <div
              style={{
                background: "linear-gradient(135deg, #E01E42 0%, #B91434 100%)",
                padding: "14px 16px",
                display: "flex",
                alignItems: "center",
                gap: 12,
                flexShrink: 0,
                fontFamily: '"Noto Sans", ui-sans-serif, system-ui, sans-serif',
              }}
            >
              {/* Avatar */}
              <div
                style={{
                  width: 40,
                  height: 40,
                  borderRadius: "50%",
                  background: "rgba(255,255,255,0.18)",
                  backdropFilter: "blur(8px)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: 18,
                  flexShrink: 0,
                  position: "relative",
                }}
              >
                ✦
                <span
                  style={{
                    position: "absolute",
                    bottom: 1,
                    right: 1,
                    width: 10,
                    height: 10,
                    background: "#4ade80",
                    borderRadius: "50%",
                    border: "2px solid #E01E42",
                  }}
                />
              </div>

              {/* Title */}
              <div style={{ flex: 1, minWidth: 0 }}>
                <div
                  style={{
                    color: "#fff",
                    fontWeight: 700,
                    fontSize: 15,
                    fontFamily: "'DM Sans', system-ui, sans-serif",
                    letterSpacing: "-0.01em",
                  }}
                >
                  CarParking AI
                </div>
                <div
                  style={{
                    color: "rgba(255,255,255,0.75)",
                    fontSize: 11,
                    display: "flex",
                    alignItems: "center",
                    gap: 5,
                    fontFamily: "'DM Sans', system-ui, sans-serif",
                  }}
                >
                  <span
                    style={{
                      width: 6,
                      height: 6,
                      background: "#4ade80",
                      borderRadius: "50%",
                      display: "inline-block",
                      animation: "blink 1.5s infinite",
                    }}
                  />
                  Online · Instant responses
                </div>
              </div>

              {/* Close */}
              <button
                onClick={() => setIsOpen(false)}
                style={{
                  background: "rgba(255,255,255,0.15)",
                  border: "none",
                  color: "#fff",
                  width: 32,
                  height: 32,
                  borderRadius: 8,
                  cursor: "pointer",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  flexShrink: 0,
                  transition: "background 0.15s",
                }}
                onMouseEnter={(e) =>
                ((e.currentTarget as HTMLButtonElement).style.background =
                  "rgba(255,255,255,0.28)")
                }
                onMouseLeave={(e) =>
                ((e.currentTarget as HTMLButtonElement).style.background =
                  "rgba(255,255,255,0.15)")
                }
              >
                <IoClose size={18} />
              </button>
            </div>

            {/* ── Messages ── */}
            <div
              style={{
                flex: 1,
                overflowY: "auto",
                padding: "16px 14px",
                display: "flex",
                flexDirection: "column",
                gap: 10,
                background: isDark ? "#0f172a" : "#f8fafc",
              }}
              className="msgs-scroll"
            >
              {messages.map((msg, i) => (
                <ChatMessage key={i} msg={msg} onSelectOption={(val, action) => handleSend(val, action)} />
              ))}

              {/* Typing indicator */}
              {isLoading && (
                <div style={{ display: "flex", gap: 8, alignItems: "flex-end" }}>
                  <div
                    style={{
                      width: 28,
                      height: 28,
                      borderRadius: "50%",
                      background: "linear-gradient(135deg, #E01E42, #B91434)",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      fontSize: 12,
                      color: "#fff",
                      flexShrink: 0,
                    }}
                  >
                    ✦
                  </div>
                  <div
                    style={{
                      background: isDark ? "#1e293b" : "#fff",
                      borderRadius: "18px 18px 18px 4px",
                      padding: "10px 14px",
                      boxShadow: isDark ? "0 1px 4px rgba(0,0,0,0.3)" : "0 1px 4px rgba(0,0,0,0.08)",
                      border: isDark ? "1px solid #334155" : "1px solid #f1f5f9",
                      display: "flex",
                      gap: 4,
                      alignItems: "center",
                    }}
                  >
                    {[0, 150, 300].map((delay) => (
                      <span
                        key={delay}
                        style={{
                          width: 7,
                          height: 7,
                          background: "#E01E42",
                          borderRadius: "50%",
                          display: "inline-block",
                          animation: `bounce 0.9s ${delay}ms infinite`,
                        }}
                      />
                    ))}
                  </div>
                </div>
              )}
              <div ref={messagesEndRef} />
            </div>

            {/* ── Input ── */}
            <div
              style={{
                padding: "10px 12px 12px",
                background: isDark ? "#0f172a" : "#fff",
                borderTop: isDark ? "1px solid #334155" : "1px solid #e2e8f0",
                flexShrink: 0,
              }}
            >
              <div
                style={{
                  display: "flex",
                  gap: 8,
                  alignItems: "center",
                  background: isDark ? "#1e293b" : "#f1f5f9",
                  borderRadius: 14,
                  padding: "4px 4px 4px 14px",
                  border: isDark ? "1.5px solid #334155" : "1.5px solid #e2e8f0",
                  transition: "border-color 0.15s",
                }}
                onFocusCapture={(e) =>
                  ((e.currentTarget as HTMLDivElement).style.borderColor = "#E01E42")
                }
                onBlurCapture={(e) =>
                  ((e.currentTarget as HTMLDivElement).style.borderColor = isDark ? "#334155" : "#e2e8f0")
                }
              >
                <input
                  type="text"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={handleKeyDown}
                  placeholder="Type a message…"
                  disabled={isLoading}
                  style={{
                    flex: 1,
                    border: "none",
                    background: "transparent",
                    outline: "none",
                    boxShadow: "none",
                    fontSize: 14,
                    color: isDark ? "#f8fafc" : "#1e293b",
                    fontFamily: '"Noto Sans", ui-sans-serif, system-ui, sans-serif',
                    padding: "8px 0",
                    minWidth: 0,
                  }}
                />
                <button
                  onClick={handleSend}
                  disabled={isLoading || !input.trim()}
                  style={{
                    width: 38,
                    height: 38,
                    borderRadius: 10,
                    border: "none",
                    cursor: isLoading || !input.trim() ? "not-allowed" : "pointer",
                    background:
                      isLoading || !input.trim()
                        ? "#cbd5e1"
                        : "linear-gradient(135deg, #E01E42 0%, #B91434 100%)",
                    color: "#fff",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    flexShrink: 0,
                    transition: "background 0.2s, transform 0.15s",
                    boxShadow:
                      isLoading || !input.trim()
                        ? "none"
                        : "0 2px 10px rgba(224,30,66,0.35)",
                  }}
                >
                  <IoSend size={16} />
                </button>
              </div>
              <p
                style={{
                  textAlign: "center",
                  fontSize: 10,
                  color: "#94a3b8",
                  marginTop: 6,
                  fontFamily: '"Noto Sans", ui-sans-serif, system-ui, sans-serif',
                  letterSpacing: "0.03em",
                }}
              >
                Powered by AI · Always here to help
              </p>
            </div>
          </div>
        </div>
      )}

      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&display=swap');

        @keyframes slideUp {
          from { opacity: 0; transform: translateY(24px); }
          to   { opacity: 1; transform: translateY(0); }
        }
        @keyframes msgIn {
          from { opacity: 0; transform: translateY(8px); }
          to   { opacity: 1; transform: translateY(0); }
        }
        @keyframes pulse {
          0%   { transform: scale(1); opacity: 0.6; }
          70%  { transform: scale(1.55); opacity: 0; }
          100% { transform: scale(1.55); opacity: 0; }
        }
        @keyframes blink {
          0%, 100% { opacity: 1; }
          50%       { opacity: 0.4; }
        }
        @keyframes bounce {
          0%, 80%, 100% { transform: translateY(0); }
          40%            { transform: translateY(-5px); }
        }

        .msgs-scroll::-webkit-scrollbar { width: 4px; }
        .msgs-scroll::-webkit-scrollbar-track { background: transparent; }
        .msgs-scroll::-webkit-scrollbar-thumb { background: #cbd5e1; border-radius: 8px; }

        /* On screens wider than 480px, render as a floating card */
        @media (min-width: 480px) {
          .chat-window {
            border-radius: 20px !important;
            margin-right: 16px !important;
            margin-bottom: 80px !important;
            height: min(88vh, 580px) !important;
            box-shadow: 0 8px 48px rgba(0,0,0,0.18) !important;
          }
        }
      `}</style>
    </>
  );
};

export default SupportBot;