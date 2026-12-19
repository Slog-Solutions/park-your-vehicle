import React from "react";
import { formatAiMarkdown } from "./common/MarkdownRenderer";
import ParkingInsightCard, { ChatUiAction, InsightCard } from "./ParkingInsightCard";

export interface Message {
  sender: "user" | "bot";
  text: string;
  card?: InsightCard | null;
  timestamp?: Date;
}

const formatTime = (date?: Date) =>
  date ? new Date(date).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" }) : "";

export default function ChatMessage({
  msg,
  onSelectOption,
}: {
  msg: Message;
  onSelectOption?: (value: string, action?: ChatUiAction) => void;
}) {
  const isUser = msg.sender === "user";

  return (
    <div className={`flex ${isUser ? "justify-end" : "justify-start"} animate-fadeIn w-full`}>
      <div className={`flex flex-col ${isUser ? "items-end" : "items-start"} max-w-[85%] min-w-0`}>
        <div
          className={`p-3.5 rounded-2xl shadow-sm text-sm leading-relaxed font-medium break-words [overflow-wrap:anywhere] ${
            isUser
              ? "bg-[#E01E42] text-white rounded-br-md shadow-xs shadow-[#E01E42]/25"
              : "bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 rounded-tl-md border border-slate-100 dark:border-slate-700 shadow-sm"
          }`}
          style={{
            fontFamily: '"Noto Sans", ui-sans-serif, system-ui, sans-serif',
            letterSpacing: "0.01em",
            margin: 0,
          }}
        >
          {isUser ? msg.text : msg.card ? <ParkingInsightCard card={msg.card} onSelectOption={onSelectOption} /> : formatAiMarkdown(msg.text)}
        </div>

        {msg.timestamp && (
          <span
            className={`text-xs mt-1 ${isUser ? "text-slate-400" : "text-slate-400"}`}
            style={{ fontFamily: '"Noto Sans", ui-sans-serif, system-ui, sans-serif' }}
          >
            {formatTime(msg.timestamp)}
          </span>
        )}
      </div>
    </div>
  );
}

