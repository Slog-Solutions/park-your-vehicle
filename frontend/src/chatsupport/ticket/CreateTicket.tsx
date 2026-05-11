import React, { useState, ChangeEvent, FormEvent } from "react";
import { useSupport } from "../context/SupportContext";

type Category = "payment" | "booking" | "parking_issue" | "account" | "general";

interface Ticket {
  _id?: string;
  subject?: string;
  category?: string;
}

interface CreateTicketProps {
  onCreated: (ticket: Ticket) => void;
  initialSubject?: string;
  supportSessionId?: string | null;
}

const CATEGORIES: { value: Category; label: string; icon: string; desc: string }[] = [
  { value: "payment",       label: "Payment / Refund",    icon: "💳", desc: "Failed payments, refunds, charges" },
  { value: "booking",       label: "Booking Issue",        icon: "📅", desc: "Cancellations, modifications, wrong time" },
  { value: "parking_issue", label: "Parking Access",       icon: "🅿️", desc: "Gate, QR code, access problems" },
  { value: "account",       label: "Account Issue",        icon: "👤", desc: "Login, OTP, profile problems" },
  { value: "general",       label: "General Question",     icon: "💬", desc: "Anything else" },
];

const CreateTicket: React.FC<CreateTicketProps> = ({ onCreated, initialSubject = "", supportSessionId = null }) => {
  const { createTicket } = useSupport();

  const [category, setCategory] = useState<Category>("general");
  const [subject, setSubject] = useState(initialSubject);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!subject.trim()) { setError("Please describe your issue."); return; }
    setLoading(true);
    setError("");
    try {
      const ticket = await createTicket({ subject: subject.trim(), category, supportSessionId: supportSessionId || undefined });
      onCreated(ticket);
    } catch (err: any) {
      setError(err?.error || err?.message || "Failed to create ticket. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const active = CATEGORIES.find(c => c.value === category)!;

  return (
    <div style={{ height: "100%", overflowY: "auto", padding: "16px 16px 24px" }}>
      <form onSubmit={handleSubmit}>

        {/* Category picker */}
        <div style={{ marginBottom: 16 }}>
          <p style={{ fontSize: 11, fontWeight: 700, color: "#94a3b8", letterSpacing: "0.08em", textTransform: "uppercase", marginBottom: 10 }}>
            What's this about?
          </p>
          <div style={{ display: "flex", flexDirection: "column", gap: 7 }}>
            {CATEGORIES.map(c => (
              <button
                key={c.value}
                type="button"
                onClick={() => setCategory(c.value)}
                style={{
                  display: "flex", alignItems: "center", gap: 12,
                  padding: "10px 14px",
                  borderRadius: 12,
                  border: `1.5px solid ${category === c.value ? "#1a1a2e" : "#e2e8f0"}`,
                  background: category === c.value ? "#1a1a2e" : "#fff",
                  cursor: "pointer",
                  textAlign: "left",
                  transition: "all 0.15s",
                }}
              >
                <span style={{ fontSize: 18, lineHeight: 1 }}>{c.icon}</span>
                <div>
                  <div style={{ fontSize: 13, fontWeight: 700, color: category === c.value ? "#fff" : "#0f172a" }}>
                    {c.label}
                  </div>
                  <div style={{ fontSize: 11, color: category === c.value ? "rgba(255,255,255,0.6)" : "#94a3b8", marginTop: 1 }}>
                    {c.desc}
                  </div>
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* Divider */}
        <div style={{ height: 1, background: "#f1f5f9", margin: "4px 0 16px" }} />

        {/* Subject */}
        <div style={{ marginBottom: 16 }}>
          <p style={{ fontSize: 11, fontWeight: 700, color: "#94a3b8", letterSpacing: "0.08em", textTransform: "uppercase", marginBottom: 8 }}>
            Describe your issue
          </p>
          <textarea
            value={subject}
            onChange={(e: ChangeEvent<HTMLTextAreaElement>) => setSubject(e.target.value)}
            placeholder={`e.g. ${active.desc}...`}
            rows={4}
            maxLength={300}
            style={{
              width: "100%", boxSizing: "border-box",
              border: "1.5px solid #e2e8f0",
              borderRadius: 12, padding: "10px 14px",
              fontSize: 13, color: "#1e293b",
              background: "#f8fafc",
              resize: "none", outline: "none",
              fontFamily: "inherit", lineHeight: 1.5,
              transition: "border-color 0.15s",
            }}
            onFocus={e => (e.target.style.borderColor = "#1a1a2e")}
            onBlur={e => (e.target.style.borderColor = "#e2e8f0")}
          />
          <div style={{ textAlign: "right", fontSize: 11, color: "#94a3b8", marginTop: 4 }}>
            {subject.length}/300
          </div>
        </div>

        {/* Error */}
        {error && (
          <div style={{
            background: "#fef2f2", border: "1px solid #fecaca",
            borderRadius: 10, padding: "10px 14px",
            fontSize: 12, color: "#dc2626", marginBottom: 14,
          }}>
            {error}
          </div>
        )}

        {/* Submit */}
        <button
          type="submit"
          disabled={loading || !subject.trim()}
          style={{
            width: "100%", padding: "13px",
            borderRadius: 12, border: "none",
            background: loading || !subject.trim()
              ? "#e2e8f0"
              : "linear-gradient(135deg,#1a1a2e,#0f3460)",
            color: loading || !subject.trim() ? "#94a3b8" : "#fff",
            fontSize: 14, fontWeight: 700,
            cursor: loading || !subject.trim() ? "not-allowed" : "pointer",
            transition: "all 0.2s",
            letterSpacing: "-0.01em",
          }}
        >
          {loading ? (
            <span style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 8 }}>
              <span style={{
                width: 14, height: 14, borderRadius: "50%",
                border: "2px solid rgba(255,255,255,0.3)",
                borderTopColor: "#fff",
                display: "inline-block",
                animation: "ctSpin 0.7s linear infinite",
              }} />
              Creating ticket…
            </span>
          ) : (
            "Submit Ticket →"
          )}
        </button>

      </form>

      <style>{`
        @keyframes ctSpin {
          to { transform: rotate(360deg); }
        }
      `}</style>
    </div>
  );
};

export default CreateTicket;
