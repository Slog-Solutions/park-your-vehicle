import React, { useState, useRef, useEffect } from "react";
import {
  FaFileInvoice,
  FaMapMarkerAlt,
  FaExclamationTriangle,
  FaTicketAlt,
  FaQuestionCircle,
  FaUserShield,
  FaMoneyBillWave,
  FaParking,
  FaUserCheck,
  FaChartLine,
  FaHeadset,
} from "react-icons/fa";
import { useRole } from "../../context/RoleContext";

interface Message {
  id: string;
  sender: "user" | "ai";
  text: string;
  timestamp: Date;
}

interface Suggestion {
  label: string;
  icon: React.ReactNode;
  query: string;
}

const BUYER_SUGGESTIONS: Suggestion[] = [
  {
    label: "Pink Parking",
    icon: <FaMapMarkerAlt className="text-pink-500" />,
    query: "What is Pink Parking?",
  },
  {
    label: "Invoice Download",
    icon: <FaFileInvoice className="text-emerald-500" />,
    query: "How to download my invoice?",
  },
  {
    label: "Verify KYC",
    icon: <FaUserShield className="text-indigo-500" />,
    query: "How to verify/update KYC?",
  },
  {
    label: "Parking Passes",
    icon: <FaTicketAlt className="text-purple-500" />,
    query: "How do parking passes work?",
  },
  {
    label: "Late Fees & Fines",
    icon: <FaExclamationTriangle className="text-amber-500" />,
    query: "What are late fee / fine rules?",
  },
  {
    label: "Open Directions",
    icon: <FaQuestionCircle className="text-sky-500" />,
    query: "How do I open directions?",
  },
];

const SELLER_SUGGESTIONS: Suggestion[] = [
  {
    label: "Host Payouts",
    icon: <FaMoneyBillWave className="text-emerald-500" />,
    query: "How do host payouts work?",
  },
  {
    label: "List Parking Space",
    icon: <FaParking className="text-teal-500" />,
    query: "How to register a new space?",
  },
  {
    label: "Walk-in Booking",
    icon: <FaUserCheck className="text-indigo-500" />,
    query: "How to handle walk-in bookings?",
  },
  {
    label: "Verify Host KYC",
    icon: <FaUserShield className="text-blue-500" />,
    query: "How to verify host KYC?",
  },
  {
    label: "Update Spot Rates",
    icon: <FaChartLine className="text-purple-500" />,
    query: "How to update space rates & pricing?",
  },
  {
    label: "Host Support Ticket",
    icon: <FaHeadset className="text-amber-500" />,
    query: "How to raise a ticket to company support?",
  },
];

const getBuyerAiResponse = (input: string): string => {
  const query = input.toLowerCase();

  if (query.includes("pink") || query.includes("female") || query.includes("woman") || query.includes("women")) {
    return "♀ **Pink Parking (Women-Only Spaces):**\nOur Platform designates women-only spots colored pink on the map with a female symbol (♀). You can enable the 'Pink Parking' filter chip on the main search screen to view only these listings.";
  }
  if (query.includes("invoice") || query.includes("receipt") || query.includes("payment status") || query.includes("bill")) {
    return "📄 **Invoice Downloading:**\nFor any paid booking, you can download a detailed PDF invoice. Go to **My Bookings**, click on the specific booking card, and select **'Download Invoice PDF'** to save the receipt directly to your device.";
  }
  if (query.includes("kyc") || query.includes("license") || query.includes("dl") || query.includes("digilocker") || query.includes("verify")) {
    return "🆔 **KYC & Verification:**\nKYC is required to register parking spaces and unlock bookings. You can verify your identity via:\n1. **Driving License (DL):** Enter details manually.\n2. **DigiLocker:** Verify instantly with your DigiLocker Document ID.\nUpdates can be made anytime in **Profile -> Update KYC**.";
  }
  if (query.includes("pass") || query.includes("passes") || query.includes("weekly") || query.includes("monthly")) {
    return "🎟️ **Parking Passes:**\nWe offer weekly and monthly parking passes for select spaces. You can view all purchased passes in the passes screen.";
  }
  if (query.includes("fine") || query.includes("late") || query.includes("overdue") || query.includes("fee")) {
    return "⚠️ **Overdue & Late Fees:**\nIf your vehicle remains parked beyond the booked duration, the booking status becomes **'overdue'** and a late fee is calculated.";
  }
  if (query.includes("direction") || query.includes("track") || query.includes("navigate") || query.includes("map") || query.includes("gps")) {
    return "🗺️ **Navigation & Directions:**\nClicking **'Track'** on an active booking card displays our directions modal for Google Maps, Apple Maps, or Waze.";
  }
  if (query.includes("hi") || query.includes("hello") || query.includes("hey") || query.includes("help")) {
    return "Hello! I am your AI parking assistant. Ask me any question or click one of the suggestions below!";
  }

  return "I understand you have a question. Feel free to ask about Pink Parking, KYC, Invoices, Passes, Directions, or Late Fees!";
};

const getSellerAiResponse = (input: string): string => {
  const query = input.toLowerCase();

  if (query.includes("payout") || query.includes("bank") || query.includes("settlement") || query.includes("money") || query.includes("earning")) {
    return "💰 **Host Payouts & Settlement:**\nYour host earnings are automatically aggregated and paid out weekly directly to your registered bank account. You can view detailed payout breakdowns, pending settlements, and history under **Dashboard -> Pay-Out**.";
  }
  if (query.includes("register") || query.includes("space") || query.includes("list") || query.includes("spot")) {
    return "🅿️ **Parking Space Registration:**\nTo list a new parking spot: Go to **Dashboard -> Register Space**, enter space title, address, total vehicle slots, pricing rates, and upload spot images. Once submitted, our team verifies and approves your listing.";
  }
  if (query.includes("walkin") || query.includes("walk-in") || query.includes("ticket") || query.includes("manual")) {
    return "🚶 **Walk-in Bookings:**\nYou can issue instant parking tickets for drivers who arrive directly without app booking. Go to **Dashboard -> Walk-in Booking**, select your space, enter driver vehicle details & duration, and issue a digital/cash walk-in ticket.";
  }
  if (query.includes("kyc") || query.includes("license") || query.includes("digilocker") || query.includes("verify") || query.includes("identity")) {
    return "🆔 **Host Identity & KYC:**\nTo accept paid bookings and receive payouts, Host KYC is required. Submit your Driving License or DigiLocker verification in **Profile -> Update KYC**. Verification is completed within 24-48 hours.";
  }
  if (query.includes("price") || query.includes("rate") || query.includes("cost") || query.includes("fee") || query.includes("pass")) {
    return "🏷️ **Updating Rates & Pricing:**\nYou can modify hourly, daily, or monthly rates for your listed spots anytime under **Dashboard -> Spaces**. Select the space and edit hourly pricing or monthly pass pricing.";
  }
  if (query.includes("ticket") || query.includes("company") || query.includes("support") || query.includes("contact")) {
    return "🏢 **Company Host Support:**\nIf you need help from company management, click **'+ New'** above or open **Help & Support** to raise a support ticket directly to our support team & captains.";
  }
  if (query.includes("hi") || query.includes("hello") || query.includes("hey") || query.includes("help")) {
    return "Hello Host! I am your AI Host Assistant. I can guide you through host payouts, registering parking spots, issuing walk-in tickets, Host KYC verification, updating rates, and raising company tickets. Ask me any question or click a suggestion below!";
  }

  return "Hello Host! Feel free to ask about Payouts, Space Registration, Walk-in Tickets, Host KYC, Space Pricing, or Company Support!";
};

const AiChatWindow: React.FC = () => {
  const { role } = useRole();
  const isSeller = role === "seller";

  const suggestions = isSeller ? SELLER_SUGGESTIONS : BUYER_SUGGESTIONS;
  const getAiReply = isSeller ? getSellerAiResponse : getBuyerAiResponse;

  const [messages, setMessages] = useState<Message[]>([
    {
      id: "welcome",
      sender: "ai",
      text: isSeller
        ? "Hello Host! I am your AI Host Assistant. Ask me anything about host payouts, registering spaces, walk-in bookings, Host KYC, or pricing, or select a suggestion below."
        : "Hello! I am your AI Assistant. Ask me anything about Pink Parking, KYC, invoices, passes, late fees, or directions, or select a suggestion below.",
      timestamp: new Date(),
    },
  ]);
  const [input, setInput] = useState("");
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const handleSend = (text?: string) => {
    const query = (text || input).trim();
    if (!query) return;

    const userMessage: Message = {
      id: Math.random().toString(),
      sender: "user",
      text: query,
      timestamp: new Date(),
    };

    setMessages((prev) => [...prev, userMessage]);
    setInput("");

    setTimeout(() => {
      const reply = getAiReply(query);
      const aiMessage: Message = {
        id: Math.random().toString(),
        sender: "ai",
        text: reply,
        timestamp: new Date(),
      };
      setMessages((prev) => [...prev, aiMessage]);
    }, 400);
  };

  const handleKey = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  return (
    <div className="flex flex-col h-full bg-[#F8FAFC]">
      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {messages.map((m) => {
          const isAi = m.sender === "ai";
          return (
            <div key={m.id} className={`flex ${isAi ? "justify-start" : "justify-end"}`}>
              <div
                className={`max-w-[85%] rounded-2xl px-4 py-3 text-xs font-semibold leading-relaxed shadow-sm ${
                  isAi
                    ? "bg-white text-slate-800 border border-slate-100 rounded-tl-none"
                    : isSeller
                    ? "bg-[#0f766e] text-white rounded-tr-none"
                    : "bg-indigo-600 text-white rounded-tr-none"
                }`}
                style={{ whiteSpace: "pre-wrap" }}
              >
                {m.text}
              </div>
            </div>
          );
        })}
        <div ref={messagesEndRef} />
      </div>

      {/* Suggestions */}
      <div className="px-4 py-2 bg-slate-50 border-t border-slate-100">
        <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-2">Common Questions</p>
        <div className="flex gap-2 overflow-x-auto pb-1.5 scrollbar-hide">
          {suggestions.map((s) => (
            <button
              key={s.label}
              type="button"
              onClick={() => handleSend(s.query)}
              className={`flex-shrink-0 flex items-center gap-1.5 bg-white border border-slate-200 px-3.5 py-2 rounded-xl text-[11px] font-extrabold text-slate-700 shadow-sm active:scale-[0.97] transition ${
                isSeller ? "hover:border-teal-500 hover:bg-teal-50/50" : "hover:border-indigo-400 hover:bg-slate-50"
              }`}
            >
              {s.icon}
              {s.label}
            </button>
          ))}
        </div>
      </div>

      {/* Input Form */}
      <div className="p-4 bg-white border-t border-slate-100 flex items-center gap-2">
        <textarea
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKey}
          placeholder="Ask a question..."
          rows={1}
          className={`flex-1 border border-slate-200 rounded-xl px-3.5 py-3 text-xs font-bold text-slate-800 focus:outline-none resize-none max-h-12 bg-slate-50 focus:bg-white transition ${
            isSeller ? "focus:border-teal-600" : "focus:border-indigo-500"
          }`}
        />
        <button
          type="button"
          onClick={() => handleSend()}
          className={`w-10 h-10 rounded-xl text-white flex items-center justify-center shrink-0 active:scale-95 transition shadow-md ${
            isSeller ? "bg-[#0f766e] hover:bg-[#115e59] shadow-teal-100" : "bg-indigo-600 hover:bg-indigo-700 shadow-indigo-100"
          }`}
        >
          <svg width="15" height="15" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M6 12L3.269 3.126A59.768 59.768 0 0121.485 12 59.77 59.77 0 013.27 20.876L5.999 12zm0 0h7.5" />
          </svg>
        </button>
      </div>
    </div>
  );
};

export default AiChatWindow;
