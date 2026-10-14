import React, { useState } from "react";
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

const SupportPage: React.FC = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { isAuthenticated } = useAuth();
  const { role } = useRole();
  const { activeTicket, openTicket, closeTicket } = useSupport();
  const [view, setView] = useState<ViewType>("list");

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

        <div className="relative flex items-center gap-3.5 px-5 pt-14 pb-[22px]">
          <button
            onClick={handleBack}
            className="flex-shrink-0 flex items-center justify-center rounded-[10px]"
            style={{
              width: 38,
              height: 38,
              backgroundColor: "rgba(255,255,255,0.15)",
              border: "1px solid rgba(255,255,255,0.25)",
            }}
          >
            <BackIcon />
          </button>

          <div className="flex-1 min-w-0">
            <h1
              className="text-white font-black text-[22px] leading-tight truncate"
              style={{ letterSpacing: -0.4 }}
            >
              {getTitle()}
            </h1>
            {view === "chat" && activeTicket && (
              <p className="text-[12px] font-medium mt-0.5" style={{ color: "rgba(255,255,255,0.60)" }}>
                Ticket #{activeTicket._id?.slice(-6).toUpperCase()} ·{" "}
                <span className="capitalize">{activeTicket.status}</span>
              </p>
            )}
            {view === "list" && (
              <p className="text-[12px] font-medium mt-0.5" style={{ color: "rgba(255,255,255,0.60)" }}>
                {t("support.chatWithAiOrAgent", "Chat with AI or a live agent")}
              </p>
            )}
          </div>

          {/* + New button — always visible for authenticated users on list or ticket-list view */}
          {(view === "list" || view === "ticket-list") && isAuthenticated && (
            <button
              onClick={() => setView("create")}
              className="flex-shrink-0 rounded-[10px] px-3 py-2 text-[12px] font-bold text-white transition"
              style={{
                backgroundColor: "rgba(255,255,255,0.15)",
                border: "1px solid rgba(255,255,255,0.25)",
              }}
            >
              {t("support.newTicket", "+ New")}
            </button>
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
            {view === "ai-chat" && <AiChatWindow />}
          </div>
        )}
      </div>
    </div>
  );
};

export default SupportPage;
