import React from "react";

// ── Types ────────────────────────────────────────────────────────────────────

interface Suggestion {
  label: string;
  value: string;
}

interface QuickRepliesProps {
  onSelect: (value: string) => void;
  visible: boolean;
}

// ── Suggestions ──────────────────────────────────────────────────────────────

const SUGGESTIONS: Suggestion[] = [
  {
    label: "💳 Payment issue",
    value: "I have a payment issue",
  },
  {
    label: "❌ Cancel booking",
    value: "I want to cancel my booking",
  },
  {
    label: "🚗 Gate not opening",
    value: "The parking gate is not opening",
  },
  {
    label: "💰 Refund status",
    value: "What is my refund status?",
  },
  {
    label: "🅿️ Find parking",
    value: "I want to find parking nearby",
  },
  {
    label: "📞 Talk to agent",
    value: "I want to talk to a live agent",
  },
];

// ── Component ────────────────────────────────────────────────────────────────

const QuickReplies: React.FC<QuickRepliesProps> = ({
  onSelect,
  visible,
}) => {
  if (!visible) return null;

  return (
    <div className="px-3 pb-2 flex gap-2 overflow-x-auto scrollbar-hide">
      {SUGGESTIONS.map((suggestion: Suggestion) => (
        <button
          key={suggestion.value}
          onClick={() => onSelect(suggestion.value)}
          className="flex-shrink-0 text-xs bg-white border border-surface-200 hover:border-brand-400 hover:bg-brand-50 hover:text-brand-700 text-surface-800 px-3 py-1.5 rounded-full transition-all whitespace-nowrap"
        >
          {suggestion.label}
        </button>
      ))}
    </div>
  );
};

export default QuickReplies;