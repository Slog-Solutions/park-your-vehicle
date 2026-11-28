import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useSupport } from "./context/SupportContext";
import TicketList from "./ticket/TicketList";
import CreateTicket from "./ticket/CreateTicket";
import ChatWindow from "./chat/ChatWindow";
import AiChatWindow from "./chat/AiChatWindow";
import { useAuth } from "../context/AuthContext";
import { useRole } from "../context/RoleContext";
import HelpSupport from "../components/dashboard/HelpSupport";
import { useTranslation } from "react-i18next";

type ViewType = "list" | "create" | "chat" | "ai-chat" | "ticket-list";

type TicketStatus = "open" | "pending" | "resolved" | "closed";

interface Ticket {
  _id: string;
  subject: string;
  status: TicketStatus;
}

const BackIcon: React.FC = () => (
  <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
  </svg>
);

const ROTATING_LABELS = [
  "Raise Ticket",
  "Chat with Customer Care",
  "File a Complaint",
];

const AnimatedSupportCTA: React.FC<{ onClick: () => void }> = ({ onClick }) => {
  const [index, setIndex] = useState(0);
  const [animState, setAnimState] = useState<"visible" | "exit" | "enter">("visible");

  useEffect(() => {
    const timer = setInterval(() => {
      // 1. Begin exit: fade & slide slightly up
      setAnimState("exit");

      // 2. Change text after exit finishes
      setTimeout(() => {
        setIndex((prev) => (prev + 1) % ROTATING_LABELS.length);
        setAnimState("enter");

        // 3. Smoothly animate in from below
        requestAnimationFrame(() => {
          setTimeout(() => {
            setAnimState("visible");
          }, 20);
        });
      }, 200);
    }, 2600);

    return () => clearInterval(timer);
  }, []);

  const getTextStyle = (): React.CSSProperties => {
    if (animState === "exit") {
      return {
        opacity: 0,
        transform: "translateY(-5px)",
        transition: "opacity 190ms ease-in, transform 190ms ease-in",
      };
    }
    if (animState === "enter") {
      return {
        opacity: 0,
        transform: "translateY(5px)",
        transition: "none",
      };
    }
    return {
      opacity: 1,
      transform: "translateY(0)",
      transition: "opacity 240ms ease-out, transform 240ms ease-out",
    };
  };

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`Support action: ${ROTATING_LABELS[index]}`}
      className="relative flex items-center justify-center flex-shrink-0 cursor-pointer overflow-hidden select-none text-white font-bold transition-all duration-200 active:scale-[0.97] rounded-[10px] sm:rounded-xl focus:outline-none focus:ring-2 focus:ring-rose-400/50 w-[158px] xs:w-[168px] sm:w-[184px] h-[38px] min-w-[158px] xs:min-w-[168px] sm:min-w-[184px] max-w-[158px] xs:max-w-[168px] sm:max-w-[184px]"
      style={{
        background: "linear-gradient(135deg, #EF4444 0%, #DC2626 100%)",
        boxShadow: "0 4px 14px rgba(220, 38, 38, 0.35)",
        border: "1px solid rgba(255, 255, 255, 0.25)",
      }}
    >
      {/* Subtle top gloss highlight */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[45%] opacity-20 rounded-t-[9px]"
        style={{
          background: "linear-gradient(180deg, rgba(255,255,255,0.7) 0%, rgba(255,255,255,0) 100%)",
        }}
      />

      {/* Rotating text with fixed dimensions to prevent layout shifts */}
      <span
        style={getTextStyle()}
        className="block px-2 text-center text-[10px] xs:text-[11px] sm:text-[12px] font-bold tracking-tight whitespace-nowrap truncate w-full pointer-events-none"
      >
        {ROTATING_LABELS[index]}
      </span>
    </button>
  );
};

const SupportPage: React.FC = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { isAuthenticated, user } = useAuth();
  const { role } = useRole();
  const { activeTicket, openTicket, closeTicket } = useSupport();
  const [view, setView] = useState<ViewType>("list");

  useEffect(() => {
    const isSuperOrAdmin = Boolean((user as any)?.isSuperAdmin || (user as any)?.isAdmin);
    const hasAgentRole = Boolean(
      role === "customer_care" ||
      role === "customercare" ||
      (user as any)?.role === "customer_care" ||
      (user as any)?.role === "customercare" ||
      (!isSuperOrAdmin && (role === "customer" || (user as any)?.role === "customer"))
    );
    if (hasAgentRole && !isSuperOrAdmin) {
      navigate("/ccdashboard", { replace: true });
    }
  }, [role, user, navigate]);

  const handleOpenTicket = (ticket: Ticket): void => {
    openTicket(ticket);
    setView("chat");
  };

  const handleBack = (): void => {
    if (view === "chat") {
      closeTicket();
      setView(role === "seller" ? "ticket-list" : "list");
    } else if (view === "create") {
      setView(role === "seller" ? "ticket-list" : "list");
    } else if (view === "ai-chat") {
      setView(role === "seller" ? "ticket-list" : "list");
    } else if (view === "ticket-list") {
      setView("list");
    } else {
      navigate(-1);
    }
  };

  const getTitle = (): string => {
    if (view === "chat") return activeTicket?.subject || t("support.title", "Support Chat");
    if (view === "create") return t("support.openTicket", "New Ticket");
    if (view === "ai-chat") return t("support.chatWithBot", "AI Parking Assistant");
    if (view === "ticket-list") return t("support.ticketHistory", "Support Tickets");
    return t("common.helpAndSupport", "Help & Support");
  };

  if (view === "list" && role === "seller") {
    return <HelpSupport onOpenChat={() => setView("ticket-list")} />;
  }

  return (
    <div
      className="min-h-screen flex flex-col bg-[#F2F4F8]"
      style={{ fontFamily: "-apple-system, BlinkMacSystemFont, 'SF Pro Display', sans-serif" }}
    >
      {/* ── Header ── */}
      <div
        className="relative overflow-hidden flex-shrink-0"
        style={{ background: "linear-gradient(135deg, #1f2125 0%, #352121 100%)" }}
      >
        <div
          className="pointer-events-none absolute rounded-full"
          style={{ top: -35, right: -25, width: 140, height: 140, backgroundColor: "rgba(255,255,255,0.06)" }}
        />
        <div
          className="pointer-events-none absolute rounded-full"
          style={{ bottom: -15, left: 60, width: 80, height: 80, backgroundColor: "rgba(255,255,255,0.04)" }}
        />

        <div className="relative flex items-center justify-between gap-2 sm:gap-3.5 px-3.5 sm:px-5 pt-12 sm:pt-14 pb-4 sm:pb-[22px]">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-shrink">
            <button
              onClick={handleBack}
              aria-label="Go back"
              className="flex-shrink-0 flex items-center justify-center rounded-[10px] text-white hover:bg-white/20 transition active:scale-95"
              style={{
                width: 38,
                height: 38,
                backgroundColor: "rgba(255,255,255,0.15)",
                border: "1px solid rgba(255,255,255,0.25)",
              }}
            >
              <BackIcon />
            </button>

            <div className="min-w-0">
              <h1
                className="text-white font-black text-[17px] sm:text-[22px] leading-tight truncate"
                style={{ letterSpacing: -0.4 }}
              >
                {getTitle()}
              </h1>
              {view === "chat" && activeTicket && (
                <p className="text-[11px] sm:text-[12px] font-medium mt-0.5 truncate" style={{ color: "rgba(255,255,255,0.60)" }}>
                  Ticket #{activeTicket._id?.slice(-6).toUpperCase()} ·{" "}
                  <span className="capitalize">{activeTicket.status}</span>
                </p>
              )}
              {view === "list" && (
                <p className="text-[11px] sm:text-[12px] font-medium mt-0.5 truncate hidden xs:block sm:block" style={{ color: "rgba(255,255,255,0.60)" }}>
                  {t("support.chatWithAiOrAgent", "Chat with AI or a live agent")}
                </p>
              )}
            </div>
          </div>

          {/* Top-Right Action Row: Start AI Chat | Animated Support CTA */}
          {(view === "list" || view === "ticket-list") && isAuthenticated && (
            <div className="flex items-center gap-1.5 sm:gap-2.5 flex-shrink-0">
              {/* Secondary button: Start AI Chat */}
              <button
                type="button"
                onClick={() => setView("ai-chat")}
                aria-label="Start AI Chat"
                className="h-[38px] px-2.5 sm:px-3.5 rounded-[10px] sm:rounded-xl font-bold text-[11px] sm:text-[12px] text-white flex items-center justify-center gap-1.5 transition-all duration-200 active:scale-[0.97] hover:bg-white/20 hover:border-white/35 focus:outline-none focus:ring-2 focus:ring-white/30 flex-shrink-0 cursor-pointer shadow-sm"
                style={{
                  backgroundColor: "rgba(255, 255, 255, 0.12)",
                  border: "1px solid rgba(255, 255, 255, 0.22)",
                  backdropFilter: "blur(8px)",
                }}
              >
                <span className="text-[12px] sm:text-[13px] leading-none" role="img" aria-label="AI">
                  🤖
                </span>
                <span className="whitespace-nowrap">Start AI Chat</span>
              </button>

              {/* Primary button: Animated Rotating CTA */}
              <AnimatedSupportCTA onClick={() => setView("create")} />
            </div>
          )}
        </div>
      </div>

      {/* ── Body ── */}
      <div className="flex-1 overflow-hidden flex flex-col">
        {!isAuthenticated ? (
          <div className="flex-1 flex flex-col items-center justify-center gap-5 px-8 text-center">
            <div className="w-16 h-16 rounded-2xl bg-[#DC2626]/10 flex items-center justify-center text-3xl">
              🔒
            </div>
            <div>
              <p className="font-black text-[18px] text-[#1C1C2E]">
                {t("support.loginToAccess", "Login to access support")}
              </p>
              <p className="text-[13px] text-[#9CA3AF] mt-1 leading-relaxed">
                {t("support.loginToAccessDesc", "Sign in to chat with our support team, create tickets, and track your issues.")}
              </p>
            </div>
            <button
              onClick={() => navigate("/login")}
              className="h-12 px-8 rounded-[13px] text-[14px] font-extrabold text-white transition active:scale-95"
              style={{ backgroundColor: "#DC2626" }}
            >
              {t("support.signIn", "Sign In")}
            </button>
          </div>
        ) : (
          <div className="flex-1 overflow-hidden bg-white">
            {view === "list" && role === "seller" && (
              <HelpSupport
                onOpenChat={() => setView("create")}
                darkMode={false}
              />
            )}
            {((view === "list" && role !== "seller") || view === "ticket-list") && (
              <TicketList
                onOpenTicket={handleOpenTicket}
                onOpenAiChat={() => setView("ai-chat")}
              />
            )}
            {view === "create" && (
              <CreateTicket
                onCreated={(ticket: Ticket) => {
                  openTicket(ticket);
                  setView("chat");
                }}
              />
            )}
            {view === "chat" && activeTicket && <ChatWindow ticket={activeTicket} />}
            {view === "ai-chat" && <AiChatWindow onOpenTicket={handleOpenTicket} />}
          </div>
        )}
      </div>
    </div>
  );
};

export default SupportPage;
