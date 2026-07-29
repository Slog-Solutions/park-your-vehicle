import React from "react";

// ── Types ────────────────────────────────────────────────────────────────────

interface TypingUser {
  name: string;
}

interface TypingIndicatorProps {
  users: TypingUser[];
}

// ── Component ────────────────────────────────────────────────────────────────

const TypingIndicator: React.FC<TypingIndicatorProps> = ({
  users,
}) => {
  if (!users.length) return null;

  const label =
    users.length === 1
      ? `${users[0].name} is typing`
      : `${users.length} people are typing`;

  return (
    <div className="flex items-start gap-2 mb-2">
      <div className="bg-surface-100 border border-surface-200 rounded-2xl rounded-bl-sm px-3 py-2 flex items-center gap-2">
        <div className="flex gap-0.5">
          {[0, 1, 2].map((i: number) => (
            <span
              key={i}
              className="block w-1.5 h-1.5 bg-surface-800 rounded-full animate-bounce"
              style={{
                animationDelay: `${i * 0.15}s`,
                animationDuration: "0.75s",
              }}
            />
          ))}
        </div>

        <span className="text-xs text-surface-800 italic">
          {label}…
        </span>
      </div>
    </div>
  );
};

export default TypingIndicator;