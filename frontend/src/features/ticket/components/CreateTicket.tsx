import React, {
  useState,
  useEffect,
  ChangeEvent,
  FormEvent,
} from "react";

import { useSupport } from "@/features/support-chat/context/SupportContext";
import { useAuth } from "@/context/AuthContext";
import { useRole } from "@/context/RoleContext";
import { supportSessionApi } from "@/features/support-chat/services/supportChatApi";
import api from "@/utils/api";

// ─── Types ────────────────────────────────────────────────────────────────────

type Category =
  | "payment"
  | "booking"
  | "parking_issue"
  | "account"
  | "general";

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

interface BookingMeta {
  bookingId: string;
  parkingTitle?: string;
  parkingAddress?: { city?: string; state?: string };
  paymentStatus?: string;
  paymentMethod?: string;
  bookingStatus?: string;
  startTime?: string;
  endTime?: string;
  vehicleNumber?: string;
  vehicleType?: string;
  basePrice?: number;
  totalPrice?: number;
  convenienceFee?: number;
  handlingFee?: number;
  discountAmount?: number;
  coupon?: string | null;
  invoiceUrl?: string | null;
  isPass?: boolean;
  passType?: string | null;
  refundStatus?: string | null;
}

interface PaymentMeta {
  bookingId: string;
  paymentId?: string | null;
  orderId?: string | null;
  paymentMethod?: string | null;
  paymentStatus?: string;
  refundStatus?: string | null;
  refundAmount?: number | null;
  razorpayRefundId?: string | null;
  basePrice?: number;
  totalPrice?: number;
  convenienceFee?: number;
  handlingFee?: number;
  discountAmount?: number;
  coupon?: string | null;
  invoiceUrl?: string | null;
  vehicleNumber?: string;
  parkingTitle?: string;
}

interface ParkingMeta {
  bookingId: string;
  parkingSpaceId?: string;
  parkingTitle?: string;
  parkingAddress?: { city?: string; state?: string };
  startTime?: string;
  endTime?: string;
  startedAt?: string;
  sessionEndAt?: string | null;
  status?: string;
  vehicleNumber?: string;
  vehicleType?: string;
  isCurrentlyParked?: boolean;
  overdueFinePaid?: boolean;
  paymentStatus?: string;
  totalPrice?: number;
}

interface SupportItem {
  id: string;
  title: string;
  subtitle?: string;
  amount?: number;
  createdAt?: string;
  type: "booking" | "payment" | "parking";
  metadata?: BookingMeta | PaymentMeta | ParkingMeta | Record<string, any>;
}

interface SupportContextData {
  booking: { type: string; total: number; latest: SupportItem[] };
  payment: { type: string; total: number; latest: SupportItem[] };
  parking: { type: string; total: number; latest: SupportItem[] };
}

// ─── Constants ────────────────────────────────────────────────────────────────

const BUYER_CATEGORIES: {
  value: Category;
  label: string;
  icon: string;
  desc: string;
  contextKey: keyof SupportContextData | null;
}[] = [
  { value: "payment",       label: "Payment / Refund",  icon: "💳", desc: "Failed payments, refunds, charges",       contextKey: "payment"  },
  { value: "booking",       label: "Booking Issue",      icon: "📅", desc: "Cancellations, modifications, wrong time", contextKey: "booking"  },
  { value: "parking_issue", label: "Parking Access",     icon: "🅿️", desc: "Gate, QR code, access problems",          contextKey: "parking"  },
  { value: "account",       label: "Account Issue",      icon: "👤", desc: "Login, OTP, profile problems",            contextKey: null       },
  { value: "general",       label: "General Question",   icon: "💬", desc: "Anything else",                           contextKey: null       },
];

const SELLER_CATEGORIES: {
  value: Category;
  label: string;
  icon: string;
  desc: string;
  contextKey: keyof SupportContextData | null;
}[] = [
  { value: "payment",       label: "Payouts & Bank Settlement", icon: "💰", desc: "Bank transfers, payout delays, commission breakdown", contextKey: null },
  { value: "parking_issue", label: "Space Listing & Spot Details", icon: "🅿️", desc: "Listing verification, spot details, map pins",      contextKey: null },
  { value: "booking",       label: "Walk-in & Customer Booking", icon: "🚗", desc: "Overstay disputes, customer check-in, slot usage", contextKey: null },
  { value: "account",       label: "Host KYC & Profile",         icon: "👤", desc: "KYC verification, document uploads, account settings", contextKey: null },
  { value: "general",       label: "General Host Support",       icon: "💬", desc: "Other queries for company management",               contextKey: null },
];

// ─── Helpers ──────────────────────────────────────────────────────────────────

// Mask phone: +91 XXXXX45678 → show only last 5 digits
const maskPhone = (phone?: string | null): string => {
  if (!phone) return "Not registered";
  const digits = phone.replace(/\D/g, "");
  if (digits.length < 5) return "XXXXX" + digits;
  const visible = digits.slice(-5);
  const masked = "X".repeat(Math.max(0, digits.length - 5));
  return "+" + masked + visible;
};

const STATUS_STYLES: Record<string, { bg: string; color: string }> = {
  completed: { bg: "#dcfce7", color: "#15803d" },
  active:    { bg: "#dbeafe", color: "#1d4ed8" },
  overdue:   { bg: "#fee2e2", color: "#dc2626" },
  accepted:  { bg: "#dbeafe", color: "#1d4ed8" },
  pending:   { bg: "#fef9c3", color: "#854d0e" },
  cancelled: { bg: "#f1f5f9", color: "#475569" },
  paid:      { bg: "#dcfce7", color: "#15803d" },
  failed:    { bg: "#fee2e2", color: "#dc2626" },
  refunded:  { bg: "#fef9c3", color: "#854d0e" },
  processed: { bg: "#dcfce7", color: "#15803d" },
};

function StatusBadge({ status }: { status?: string | null }) {
  if (!status) return null;
  const s = STATUS_STYLES[status] || { bg: "#f1f5f9", color: "#475569" };
  return (
    <span style={{ display: "inline-block", fontSize: 10, fontWeight: 700, letterSpacing: "0.04em", textTransform: "uppercase", padding: "2px 7px", borderRadius: 99, background: s.bg, color: s.color }}>
      {status}
    </span>
  );
}

function fmt(dt?: string | null) {
  if (!dt) return "—";
  return new Date(dt).toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
}

function fmtAmt(n?: number | null) {
  if (n == null || n === 0) return null;
  return "₹" + Number(n).toFixed(2);
}

function shortId(id?: string) {
  if (!id) return "—";
  return "…" + id.slice(-8);
}

// ─── Detail Row ───────────────────────────────────────────────────────────────

function DetailRow({ label, value }: { label: string; value?: React.ReactNode }) {
  if (value == null || value === "" || value === "—") return null;
  return (
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12, padding: "7px 0", borderBottom: "1px solid #f1f5f9" }}>
      <span style={{ fontSize: 12, color: "#94a3b8", flexShrink: 0 }}>{label}</span>
      <span style={{ fontSize: 12, color: "#1e293b", textAlign: "right", wordBreak: "break-all" }}>{value}</span>
    </div>
  );
}

// ─── Item Detail Panels ───────────────────────────────────────────────────────

function BookingDetail({ m }: { m: BookingMeta }) {
  return (
    <div style={{ marginTop: 12, paddingTop: 12, borderTop: "1px solid #f1f5f9" }}>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginBottom: 12 }}>
        {[
          { label: "Total",   value: fmtAmt(m.totalPrice) },
          { label: "Status",  value: <StatusBadge status={m.bookingStatus} /> },
          { label: "Payment", value: <StatusBadge status={m.paymentStatus} /> },
          { label: "Method",  value: m.paymentMethod || "—" },
        ].map(({ label, value }) =>
          value ? (
            <div key={label} style={{ background: "#f8fafc", borderRadius: 10, padding: "8px 10px" }}>
              <p style={{ margin: 0, fontSize: 10, color: "#94a3b8", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.06em" }}>{label}</p>
              <p style={{ margin: "4px 0 0", fontSize: 13, fontWeight: 700, color: "#0f172a" }}>{value}</p>
            </div>
          ) : null
        )}
      </div>
      <DetailRow label="Booking ID"      value={shortId(m.bookingId)} />
      <DetailRow label="Parking"         value={m.parkingTitle + (m.parkingAddress?.city ? ` · ${m.parkingAddress.city}` : "")} />
      <DetailRow label="Vehicle"         value={m.vehicleNumber + (m.vehicleType ? ` (${m.vehicleType})` : "")} />
      <DetailRow label="Check-in"        value={fmt(m.startTime)} />
      <DetailRow label="Check-out"       value={fmt(m.endTime)} />
      <DetailRow label="Base price"      value={fmtAmt(m.basePrice)} />
      <DetailRow label="Convenience fee" value={fmtAmt(m.convenienceFee)} />
      <DetailRow label="Handling fee"    value={fmtAmt(m.handlingFee)} />
      {(m.discountAmount ?? 0) > 0 && <DetailRow label="Discount" value={`−${fmtAmt(m.discountAmount)}`} />}
      {m.coupon && <DetailRow label="Coupon" value={m.coupon} />}
      {m.refundStatus && <DetailRow label="Refund" value={<StatusBadge status={m.refundStatus} />} />}
      {m.invoiceUrl && (
        <a href={m.invoiceUrl} target="_blank" rel="noopener noreferrer" style={{ display: "inline-flex", alignItems: "center", gap: 5, marginTop: 10, fontSize: 12, color: "#2563eb", textDecoration: "none", fontWeight: 600 }}>
          📄 Download invoice
        </a>
      )}
    </div>
  );
}

function PaymentDetail({ m }: { m: PaymentMeta }) {
  return (
    <div style={{ marginTop: 12, paddingTop: 12, borderTop: "1px solid #f1f5f9" }}>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginBottom: 12 }}>
        {[
          { label: "Amount", value: fmtAmt(m.totalPrice) },
          { label: "Status", value: <StatusBadge status={m.paymentStatus} /> },
          { label: "Method", value: m.paymentMethod || "—" },
          { label: "Refund", value: m.refundStatus ? <StatusBadge status={m.refundStatus} /> : "—" },
        ].map(({ label, value }) =>
          value && value !== "—" ? (
            <div key={label} style={{ background: "#f8fafc", borderRadius: 10, padding: "8px 10px" }}>
              <p style={{ margin: 0, fontSize: 10, color: "#94a3b8", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.06em" }}>{label}</p>
              <p style={{ margin: "4px 0 0", fontSize: 13, fontWeight: 700, color: "#0f172a" }}>{value}</p>
            </div>
          ) : null
        )}
      </div>
      <DetailRow label="Booking ID"      value={shortId(m.bookingId)} />
      <DetailRow label="Parking"         value={m.parkingTitle} />
      <DetailRow label="Vehicle"         value={m.vehicleNumber} />
      {m.paymentId  && <DetailRow label="Payment ID" value={m.paymentId} />}
      {m.orderId    && <DetailRow label="Order ID"   value={m.orderId} />}
      <DetailRow label="Base price"      value={fmtAmt(m.basePrice)} />
      <DetailRow label="Convenience fee" value={fmtAmt(m.convenienceFee)} />
      <DetailRow label="Handling fee"    value={fmtAmt(m.handlingFee)} />
      {(m.discountAmount ?? 0) > 0 && <DetailRow label="Discount" value={`−${fmtAmt(m.discountAmount)}`} />}
      {m.coupon      && <DetailRow label="Coupon"        value={m.coupon} />}
      {m.refundAmount != null && <DetailRow label="Refund amount" value={fmtAmt(m.refundAmount)} />}
      {m.razorpayRefundId && <DetailRow label="Refund ID"     value={m.razorpayRefundId} />}
      {m.invoiceUrl  && (
        <a href={m.invoiceUrl} target="_blank" rel="noopener noreferrer" style={{ display: "inline-flex", alignItems: "center", gap: 5, marginTop: 10, fontSize: 12, color: "#2563eb", textDecoration: "none", fontWeight: 600 }}>
          📄 Download invoice
        </a>
      )}
    </div>
  );
}

function ParkingDetail({ m }: { m: ParkingMeta }) {
  const isOverdue = m.status === "overdue";
  return (
    <div style={{ marginTop: 12, paddingTop: 12, borderTop: "1px solid #f1f5f9" }}>
      {isOverdue && !m.overdueFinePaid && (
        <div style={{ background: "#fff7ed", border: "1px solid #fed7aa", borderRadius: 10, padding: "9px 12px", fontSize: 12, color: "#9a3412", fontWeight: 600, marginBottom: 12 }}>
          ⚠️ This session is overdue. Fine payment is pending.
        </div>
      )}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginBottom: 12 }}>
        {[
          { label: "Total",            value: fmtAmt(m.totalPrice) },
          { label: "Status",           value: <StatusBadge status={m.status} /> },
          { label: "Currently parked", value: m.isCurrentlyParked ? "Yes" : "No" },
          { label: "Fine paid",        value: isOverdue ? (m.overdueFinePaid ? "Yes" : "No") : null },
        ].filter(x => x.value != null).map(({ label, value }) => (
          <div key={label} style={{ background: "#f8fafc", borderRadius: 10, padding: "8px 10px" }}>
            <p style={{ margin: 0, fontSize: 10, color: "#94a3b8", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.06em" }}>{label}</p>
            <p style={{ margin: "4px 0 0", fontSize: 13, fontWeight: 700, color: "#0f172a" }}>{value}</p>
          </div>
        ))}
      </div>
      <DetailRow label="Booking ID"  value={shortId(m.bookingId)} />
      <DetailRow label="Location"    value={m.parkingTitle + (m.parkingAddress?.city ? ` · ${m.parkingAddress.city}` : "")} />
      <DetailRow label="Vehicle"     value={m.vehicleNumber + (m.vehicleType ? ` (${m.vehicleType})` : "")} />
      <DetailRow label="Booked from" value={fmt(m.startTime)} />
      <DetailRow label="Booked until" value={fmt(m.endTime)} />
      <DetailRow label="Checked in at" value={fmt(m.startedAt)} />
    </div>
  );
}

// ─── Item Card ────────────────────────────────────────────────────────────────

function ItemCard({
  item, isSelected, isExpanded, onSelect, onToggleExpand,
}: {
  item: SupportItem;
  isSelected: boolean;
  isExpanded: boolean;
  onSelect: () => void;
  onToggleExpand: () => void;
}) {
  const m = item.metadata as any;
  const primaryStatus = m?.bookingStatus || m?.paymentStatus || m?.status;

  return (
    <div style={{ borderRadius: 12, border: isSelected ? "1.5px solid #1a1a2e" : "1px solid #e2e8f0", background: isSelected ? "#1a1a2e" : "#fff", overflow: "hidden", transition: "all 0.15s" }}>
      <button type="button" onClick={onSelect} style={{ width: "100%", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, padding: "11px 14px", background: "transparent", border: "none", cursor: "pointer", textAlign: "left" }}>
        <div style={{ minWidth: 0, flex: 1 }}>
          <div style={{ fontSize: 13, fontWeight: 700, color: isSelected ? "#fff" : "#0f172a", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{item.title}</div>
          <div style={{ fontSize: 11, marginTop: 2, color: isSelected ? "rgba(255,255,255,0.6)" : "#64748b" }}>{item.subtitle}</div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 4, flexShrink: 0 }}>
          {item.amount != null && (
            <span style={{ fontSize: 13, fontWeight: 700, color: isSelected ? "#4ade80" : "#0f172a" }}>₹{item.amount.toFixed(2)}</span>
          )}
          {primaryStatus && !isSelected && <StatusBadge status={primaryStatus} />}
        </div>
      </button>

      {isSelected && (
        <button type="button" onClick={onToggleExpand} style={{ width: "100%", display: "flex", alignItems: "center", justifyContent: "center", gap: 5, padding: "6px", background: "rgba(255,255,255,0.07)", border: "none", borderTop: "1px solid rgba(255,255,255,0.1)", cursor: "pointer", fontSize: 11, color: "rgba(255,255,255,0.55)", fontWeight: 600, letterSpacing: "0.04em" }}>
          {isExpanded ? "▲ Hide details" : "▼ View details"}
        </button>
      )}

      {isSelected && isExpanded && (
        <div style={{ background: "#fff", padding: "4px 14px 14px", borderTop: "1px solid rgba(255,255,255,0.1)" }}>
          {item.type === "booking" && <BookingDetail m={m as BookingMeta} />}
          {item.type === "payment" && <PaymentDetail m={m as PaymentMeta} />}
          {item.type === "parking" && <ParkingDetail m={m as ParkingMeta} />}
        </div>
      )}
    </div>
  );
}

// ─── Main Component ───────────────────────────────────────────────────────────

const CreateTicket: React.FC<CreateTicketProps> = ({
  onCreated,
  initialSubject = "",
  supportSessionId = null,
}) => {
  const { createTicket } = useSupport();
  const { user } = useAuth();
  const { role } = useRole();

  const CATEGORIES = role === "seller" ? SELLER_CATEGORIES : BUYER_CATEGORIES;

  const [category, setCategory]       = useState<Category>("general");
  const [subject, setSubject]         = useState(initialSubject);
  const [contactName, setContactName] = useState((user as any)?.name || "");
  const [loading, setLoading]         = useState(false);
  const [error, setError]             = useState("");

  // context fetch
  const [contextLoading, setContextLoading] = useState(false);
  const [contextData, setContextData]       = useState<SupportContextData | null>(null);

  // seller spaces fetch
  const [sellerSpaces, setSellerSpaces]     = useState<any[]>([]);
  const [selectedSpaceId, setSelectedSpaceId] = useState<string>("");

  // per-category items
  const [supportItems, setSupportItems] = useState<SupportItem[]>([]);
  const [showAll, setShowAll]           = useState(false);

  // selected item & expand
  const [selectedItem, setSelectedItem] = useState<SupportItem | null>(null);
  const [expandedId, setExpandedId]     = useState<string | null>(null);

  // derived masked phone
  const maskedPhone = maskPhone((user as any)?.phone);

  // ── fetch seller spaces if seller ─────────────────────────────────────────
  useEffect(() => {
    if (role === "seller") {
      api.get("/parking-spaces")
        .then((res) => {
          const list = res.data?.data || res.data?.spaces || (Array.isArray(res.data) ? res.data : []);
          setSellerSpaces(list);
        })
        .catch(() => {});
    }
  }, [role]);

  // ── fetch support context once ─────────────────────────────────────────────
  useEffect(() => {
    const fetchContext = async () => {
      try {
        setContextLoading(true);
        const res = await supportSessionApi.getSupportContext();
        setContextData(res?.data ?? null);
      } catch (err) {
        console.error("support context error", err);
      } finally {
        setContextLoading(false);
      }
    };
    fetchContext();
  }, []);

  // ── sync contact name from auth user ─────────────────────────────────────
  useEffect(() => {
    if ((user as any)?.name && !contactName) {
      setContactName((user as any).name);
    }
  }, [user]);

  // ── resolve items when category changes ──────────────────────────────────
  useEffect(() => {
    if (!contextData) return;
    setSelectedItem(null);
    setExpandedId(null);
    setShowAll(false);
    const catDef = CATEGORIES.find(c => c.value === category);
    if (!catDef?.contextKey) { setSupportItems([]); return; }
    const section = contextData[catDef.contextKey];
    setSupportItems(section?.latest ?? []);
  }, [category, contextData]);

  // ── handlers ──────────────────────────────────────────────────────────────
  const handleSelectItem = (item: SupportItem) => {
    const alreadySelected = selectedItem?.id === item.id;
    setSelectedItem(alreadySelected ? null : item);
    setExpandedId(null);
    if (!alreadySelected && !subject.trim()) {
      setSubject(`Issue with ${item.title}`);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!subject.trim()) { setError("Please describe your issue."); return; }
    if (!contactName.trim()) { setError("Please enter your name."); return; }
    setLoading(true);
    setError("");
    try {
      const ticket = await createTicket({
        subject: subject.trim(),
        category,
        supportSessionId: supportSessionId || undefined,
        // @ts-ignore — contactName is accepted by updated backend
        contactName: contactName.trim(),
        metadata: {
          supportType: category,
          supportItemId: selectedItem?.id,
          ...(selectedItem?.metadata ?? {}),
        },
      });
      onCreated(ticket);
    } catch (err: any) {
      setError(err?.error || err?.message || "Failed to create ticket. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  // ── derived ───────────────────────────────────────────────────────────────
  const active       = CATEGORIES.find(c => c.value === category)!;
  const hasContext   = !!active.contextKey;
  const catDef       = CATEGORIES.find(c => c.value === category);
  const sectionTotal = catDef?.contextKey ? (contextData?.[catDef.contextKey]?.total ?? 0) : 0;
  const visibleItems = showAll ? supportItems : supportItems.slice(0, 3);
  const canShowMore  = supportItems.length > 3 && !showAll;

  // Show seller-connection banner when a booking/parking item is selected
  const showSellerBanner = !!selectedItem && (category === "booking" || category === "parking_issue");

  // ── render ────────────────────────────────────────────────────────────────
  return (
    <div style={{ height: "100%", overflowY: "auto", padding: "16px 16px 28px" }}>
      <form onSubmit={handleSubmit}>

        {/* ── Identity section ── */}
        <div style={{ marginBottom: 16, background: "#f8fafc", borderRadius: 14, padding: "12px 14px", border: "1px solid #e2e8f0" }}>
          <p style={labelStyle}>Your contact info</p>

          {/* Name field */}
          <div style={{ marginBottom: 10 }}>
            <label style={{ fontSize: 11, color: "#64748b", fontWeight: 600, display: "block", marginBottom: 4 }}>
              Full name
            </label>
            <input
              type="text"
              value={contactName}
              onChange={(e: ChangeEvent<HTMLInputElement>) => setContactName(e.target.value)}
              placeholder="Enter your name"
              maxLength={80}
              style={{
                width: "100%", boxSizing: "border-box",
                border: "1.5px solid #e2e8f0", borderRadius: 10,
                padding: "8px 12px", fontSize: 13, color: "#1e293b",
                background: "#fff", outline: "none", fontFamily: "inherit",
              }}
              onFocus={e => (e.target.style.borderColor = "#1a1a2e")}
              onBlur={e  => (e.target.style.borderColor = "#e2e8f0")}
            />
          </div>

          {/* Masked phone (read-only) */}
          <div>
            <label style={{ fontSize: 11, color: "#64748b", fontWeight: 600, display: "block", marginBottom: 4 }}>
              Registered mobile
            </label>
            <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "8px 12px", borderRadius: 10, background: "#e9f0fb", border: "1.5px solid #c7d7f5" }}>
              <span style={{ fontSize: 15 }}>🔒</span>
              <span style={{ fontSize: 13, color: "#334155", fontWeight: 600, letterSpacing: "0.08em", fontFamily: "monospace" }}>
                {maskedPhone}
              </span>
              <span style={{ fontSize: 10, color: "#64748b", marginLeft: "auto" }}>Masked for privacy</span>
            </div>
          </div>
        </div>

        {/* ── Category selector ── */}
        <div style={{ marginBottom: 16 }}>
          <p style={labelStyle}>What's this about?</p>
          <div style={{ display: "flex", flexDirection: "column", gap: 7 }}>
            {CATEGORIES.map(c => {
              const sel = category === c.value;
              return (
                <button
                  key={c.value}
                  type="button"
                  onClick={() => setCategory(c.value)}
                  style={{ display: "flex", alignItems: "center", gap: 12, padding: "10px 14px", borderRadius: 12, border: `1.5px solid ${sel ? "#1a1a2e" : "#e2e8f0"}`, background: sel ? "#1a1a2e" : "#fff", cursor: "pointer", textAlign: "left", transition: "all 0.15s" }}
                >
                  <span style={{ fontSize: 18, lineHeight: 1 }}>{c.icon}</span>
                  <div>
                    <div style={{ fontSize: 13, fontWeight: 700, color: sel ? "#fff" : "#0f172a" }}>{c.label}</div>
                    <div style={{ fontSize: 11, color: sel ? "rgba(255,255,255,0.6)" : "#94a3b8", marginTop: 1 }}>{c.desc}</div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* ── Seller Parking Space Selector ── */}
        {role === "seller" && sellerSpaces.length > 0 && (
          <div style={{ marginBottom: 16, background: "#f8fafc", borderRadius: 14, padding: "12px 14px", border: "1px solid #e2e8f0" }}>
            <p style={labelStyle}>Link to your parking space (optional)</p>
            <select
              value={selectedSpaceId}
              onChange={(e) => {
                const id = e.target.value;
                setSelectedSpaceId(id);
                const space = sellerSpaces.find((s) => String(s._id) === String(id));
                if (space && !subject.trim()) {
                  setSubject(`Issue regarding space: ${space.title}`);
                }
              }}
              style={{
                width: "100%",
                boxSizing: "border-box",
                border: "1.5px solid #e2e8f0",
                borderRadius: 10,
                padding: "9px 12px",
                fontSize: 13,
                color: "#1e293b",
                background: "#fff",
                outline: "none",
                fontFamily: "inherit",
                fontWeight: 600,
              }}
            >
              <option value="">-- Select a Parking Space --</option>
              {sellerSpaces.map((s) => (
                <option key={s._id} value={s._id}>
                  🅿️ {s.title} ({s.address?.city || s.address?.state || "Active Spot"})
                </option>
              ))}
            </select>
          </div>
        )}

        {/* ── Context section ── */}
        {hasContext && (
          <div style={{ marginBottom: 16 }}>
            {contextLoading && (
              <div style={{ padding: "10px 0", fontSize: 12, color: "#64748b" }}>Loading your data…</div>
            )}

            {!contextLoading && supportItems.length > 0 && (
              <>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 10 }}>
                  <p style={{ ...labelStyle, marginBottom: 0 }}>Select related {active.label.toLowerCase()}</p>
                  {sectionTotal > 0 && <span style={{ fontSize: 11, color: "#94a3b8" }}>{sectionTotal} total</span>}
                </div>

                <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  {visibleItems.map(item => (
                    <ItemCard
                      key={item.id}
                      item={item}
                      isSelected={selectedItem?.id === item.id}
                      isExpanded={expandedId === item.id}
                      onSelect={() => handleSelectItem(item)}
                      onToggleExpand={() => setExpandedId(prev => prev === item.id ? null : item.id)}
                    />
                  ))}

                  {canShowMore && (
                    <button type="button" onClick={() => setShowAll(true)} style={{ border: "1px dashed #cbd5e1", background: "#f8fafc", borderRadius: 12, padding: "10px", fontSize: 12, cursor: "pointer", fontWeight: 600, color: "#334155" }}>
                      Show {supportItems.length - 3} more →
                    </button>
                  )}
                </div>
              </>
            )}

            {!contextLoading && supportItems.length === 0 && (
              <div style={{ padding: "14px", background: "#f8fafc", borderRadius: 12, fontSize: 12, color: "#94a3b8", textAlign: "center", marginBottom: 8 }}>
                No recent {active.label.toLowerCase()} found
              </div>
            )}
          </div>
        )}

        {/* ── Seller connection banner ── */}
        {showSellerBanner && (
          <div style={{ marginBottom: 14, background: "#eff6ff", border: "1px solid #bfdbfe", borderRadius: 12, padding: "11px 14px", display: "flex", alignItems: "flex-start", gap: 10 }}>
            <span style={{ fontSize: 18, flexShrink: 0 }}>🏪</span>
            <div>
              <p style={{ margin: 0, fontSize: 12, fontWeight: 700, color: "#1d4ed8" }}>You'll be connected to your parking host</p>
              <p style={{ margin: "3px 0 0", fontSize: 11, color: "#3b82f6", lineHeight: 1.4 }}>
                Your query will be routed directly to the seller who owns this parking space. They'll reply here.
              </p>
            </div>
          </div>
        )}

        {/* ── Divider ── */}
        <div style={{ height: 1, background: "#f1f5f9", margin: "4px 0 16px" }} />

        {/* ── Description ── */}
        <div style={{ marginBottom: 16 }}>
          <p style={labelStyle}>Describe your issue</p>
          <textarea
            value={subject}
            onChange={(e: ChangeEvent<HTMLTextAreaElement>) => setSubject(e.target.value)}
            placeholder={`e.g. ${active.desc}…`}
            rows={4}
            maxLength={300}
            style={{ width: "100%", boxSizing: "border-box", border: "1.5px solid #e2e8f0", borderRadius: 12, padding: "10px 14px", fontSize: 13, color: "#1e293b", background: "#f8fafc", resize: "none", outline: "none", fontFamily: "inherit", lineHeight: 1.5 }}
            onFocus={e => (e.target.style.borderColor = "#1a1a2e")}
            onBlur={e  => (e.target.style.borderColor = "#e2e8f0")}
          />
          <div style={{ textAlign: "right", fontSize: 11, color: "#94a3b8", marginTop: 4 }}>{subject.length}/300</div>
        </div>

        {/* ── Selected item summary ── */}
        {selectedItem && (
          <div style={{ background: "#f0fdf4", border: "1px solid #bbf7d0", borderRadius: 10, padding: "9px 13px", fontSize: 12, color: "#15803d", fontWeight: 600, marginBottom: 14, display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <span>✓ Linked: {selectedItem.title}</span>
            <button type="button" onClick={() => setSelectedItem(null)} style={{ background: "none", border: "none", cursor: "pointer", fontSize: 14, color: "#15803d", padding: 0, lineHeight: 1 }}>×</button>
          </div>
        )}

        {/* ── Call-back hint ── */}
        <div style={{ marginBottom: 14, background: "#fff7ed", border: "1px solid #fed7aa", borderRadius: 12, padding: "10px 14px", display: "flex", alignItems: "flex-start", gap: 10 }}>
          <span style={{ fontSize: 16, flexShrink: 0 }}>📞</span>
          <div>
            <p style={{ margin: 0, fontSize: 12, fontWeight: 700, color: "#9a3412" }}>Not satisfied? Request a callback</p>
            <p style={{ margin: "2px 0 0", fontSize: 11, color: "#c2410c", lineHeight: 1.4 }}>
              After submitting, open the chat and tap <strong>Call Now</strong>. An agent will call back via masked Exotel line within seconds.
            </p>
          </div>
        </div>

        {/* ── Error ── */}
        {error && (
          <div style={{ background: "#fef2f2", border: "1px solid #fecaca", borderRadius: 10, padding: "10px 14px", fontSize: 12, color: "#dc2626", marginBottom: 14 }}>
            {error}
          </div>
        )}

        {/* ── Submit ── */}
        <button
          type="submit"
          disabled={loading || !subject.trim() || !contactName.trim()}
          style={{
            width: "100%", padding: "13px", borderRadius: 12, border: "none",
            background: loading || !subject.trim() || !contactName.trim()
              ? "#e2e8f0"
              : "linear-gradient(135deg,#1a1a2e,#0f3460)",
            color: loading || !subject.trim() || !contactName.trim() ? "#94a3b8" : "#fff",
            fontSize: 14, fontWeight: 700,
            cursor: loading || !subject.trim() || !contactName.trim() ? "not-allowed" : "pointer",
          }}
        >
          {loading ? "Creating ticket…" : "Submit Ticket →"}
        </button>

      </form>
    </div>
  );
};

// ─── Shared styles ────────────────────────────────────────────────────────────

const labelStyle: React.CSSProperties = {
  fontSize: 11,
  fontWeight: 700,
  color: "#94a3b8",
  letterSpacing: "0.08em",
  textTransform: "uppercase",
  marginBottom: 10,
};

export default CreateTicket;
