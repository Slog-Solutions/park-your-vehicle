import React, { useEffect, useState } from "react";
import api from "../../utils/api";

/* ─── types ─────────────────────────────────────────── */
interface PassEntry {
  checkIn: string | null;
  checkOut: string | null;
  durationMinutes: number | null;
}

interface Pass {
  bookingId: string;
  name: string;
  email: string;
  vehicleNumber: string;
  vehicleType: string;
  status: string;
  paymentStatus: string;
  isCurrentlyParked: boolean;
  action: "checkin" | "checkout";
  passCode: string;
  passType: string;
  validFrom: string;
  validTill: string;
  totalEntries: number;
  lastEntry: { checkInTime?: string; checkOutTime?: string } | null;
}

interface HistoryState {
  open: boolean;
  bookingId: string | null;
  loading: boolean;
  data: PassEntry[];
  total: number;
}

/* ─── helpers ─────────────────────────────────────────── */
const fmt = (iso: string | null | undefined) => {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("en-IN", {
    day: "2-digit", month: "short", year: "numeric",
    hour: "2-digit", minute: "2-digit",
  });
};

const fmtDur = (mins: number | null) => {
  if (mins === null || mins === undefined) return "—";
  const h = Math.floor(mins / 60);
  const m = Math.round(mins % 60);
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
};

const VEHICLE_ICON: Record<string, string> = {
  twoWheeler: "🛵",
  fourWheeler: "🚗",
  heavyWheeler: "🚛",
};

const STATUS_PILL: Record<string, string> = {
  accepted: "pill-blue",
  active: "pill-green",
  completed: "pill-gray",
  cancelled: "pill-red",
  pending: "pill-yellow",
  overdue: "pill-orange",
};

const PASS_TYPE_LABEL: Record<string, string> = {
  weekly: "Weekly Pass",
  monthly: "Monthly Pass",
};

/* ═══════════════════════════════════════════════════════
   COMPONENT
═══════════════════════════════════════════════════════ */
const Pass: React.FC = () => {
  const [passes, setPasses] = useState<Pass[]>([]);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState("");

  /* per-pass OTP input & action states */
  const [otpMap, setOtpMap] = useState<Record<string, string>>({});
  const [actionLoading, setActionLoading] = useState<Record<string, boolean>>({});
  const [actionMsg, setActionMsg] = useState<Record<string, { ok: boolean; text: string }>>({});

  /* history drawer */
  const [history, setHistory] = useState<HistoryState>({
    open: false, bookingId: null, loading: false, data: [], total: 0,
  });

  /* filter */
  const [filter, setFilter] = useState<"all" | "parked" | "away">("all");

  /* ── fetch passes ── */
  const fetchPasses = async () => {
    setLoading(true);
    setFetchError("");
    try {
      const res = await api.get("/booking/seller/pass-booking-data");
      setPasses(res.data.bookings || []);
    } catch (err: any) {
      setFetchError(err?.response?.data?.message || "Failed to load passes.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchPasses(); }, []);

  /* ── checkin ── */
  const handleCheckin = async (bookingId: string) => {
    const passCode = otpMap[bookingId]?.trim();
    if (!passCode) return setMsg(bookingId, false, "Enter the pass code.");
    setActionLoading(p => ({ ...p, [bookingId]: true }));
    try {
      const res = await api.post("/booking/seller/pass-check-in", { bookingId, passCode });
      setMsg(bookingId, true, res.data.message || "Check-in successful!");
      setOtpMap(p => ({ ...p, [bookingId]: "" }));
      fetchPasses();
    } catch (err: any) {
      setMsg(bookingId, false, err?.response?.data?.message || "Check-in failed.");
    } finally {
      setActionLoading(p => ({ ...p, [bookingId]: false }));
    }
  };

  /* ── checkout ── */
  const handleCheckout = async (bookingId: string) => {
    const passCode = otpMap[bookingId]?.trim();
    if (!passCode) return setMsg(bookingId, false, "Enter the pass code.");
    setActionLoading(p => ({ ...p, [bookingId]: true }));
    try {
      const res = await api.post("/booking/seller/pass-check-out", { bookingId, passCode });
      setMsg(bookingId, true, res.data.message || "Check-out successful!");
      setOtpMap(p => ({ ...p, [bookingId]: "" }));
      fetchPasses();
    } catch (err: any) {
      setMsg(bookingId, false, err?.response?.data?.message || "Check-out failed.");
    } finally {
      setActionLoading(p => ({ ...p, [bookingId]: false }));
    }
  };

  const setMsg = (id: string, ok: boolean, text: string) =>
    setActionMsg(p => ({ ...p, [id]: { ok, text } }));

  /* ── history ── */
  const openHistory = async (bookingId: string) => {
    setHistory({ open: true, bookingId, loading: true, data: [], total: 0 });
    try {
      const res = await api.get(`/booking/seller/pass-history/${bookingId}`);
      setHistory(h => ({
        ...h,
        loading: false,
        data: res.data.history || [],
        total: res.data.totalEntries || 0,
      }));
    } catch {
      setHistory(h => ({ ...h, loading: false }));
    }
  };

  const closeHistory = () =>
    setHistory({ open: false, bookingId: null, loading: false, data: [], total: 0 });

  /* ── filtered ── */
  const filtered = passes.filter(p => {
    if (filter === "parked") return p.isCurrentlyParked;
    if (filter === "away") return !p.isCurrentlyParked;
    return true;
  });

  /* ══════════════════════════════════════════════════════
     RENDER
  ══════════════════════════════════════════════════════ */
  return (
    <div className="pass-root">
      <style>{`
        *{box-sizing:border-box;}
        .pass-root{font-family:'Segoe UI',system-ui,sans-serif;padding:24px;max-width:900px;margin:0 auto;color:#1a1a2e;min-height:100vh;}

        /* header */
        .pass-header{display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;flex-wrap:wrap;gap:10px;}
        .pass-title{font-size:24px;font-weight:800;margin:0;}
        .pass-sub{color:#6b7280;font-size:14px;margin:0 0 20px;}
        .pass-refresh{padding:8px 16px;border-radius:8px;border:1.5px solid #e5e7eb;background:#fff;cursor:pointer;font-size:13px;font-weight:600;color:#4f46e5;transition:all .15s;}
        .pass-refresh:hover{background:#eef2ff;border-color:#a5b4fc;}

        /* filters */
        .pass-filters{display:flex;gap:8px;margin-bottom:20px;flex-wrap:wrap;}
        .pass-filter-btn{padding:7px 16px;border-radius:20px;border:2px solid #e5e7eb;background:#fff;cursor:pointer;font-size:13px;font-weight:600;transition:all .15s;color:#374151;}
        .pass-filter-btn:hover{border-color:#a5b4fc;}
        .pass-filter-btn.active{background:#4f46e5;color:#fff;border-color:#4f46e5;}
        .pass-filter-btn.active-green{background:#16a34a;color:#fff;border-color:#16a34a;}
        .pass-filter-btn.active-gray{background:#374151;color:#fff;border-color:#374151;}

        /* empty / loading */
        .pass-empty{text-align:center;padding:60px 20px;color:#9ca3af;}
        .pass-empty-icon{font-size:48px;margin-bottom:12px;}
        .pass-loading{display:flex;align-items:center;gap:10px;padding:40px;color:#555;}
        .pass-spinner{width:20px;height:20px;border:3px solid #ddd;border-top-color:#4f46e5;border-radius:50%;animation:spin .8s linear infinite;}
        @keyframes spin{to{transform:rotate(360deg);}}
        .pass-err{background:#fee2e2;color:#991b1b;border:1px solid #fca5a5;padding:12px 16px;border-radius:10px;font-size:14px;margin-bottom:16px;}

        /* grid */
        .pass-grid{display:grid;gap:16px;}

        /* card */
        .pass-card{background:#fff;border:1.5px solid #e5e7eb;border-radius:16px;overflow:hidden;transition:box-shadow .2s;}
        .pass-card:hover{box-shadow:0 4px 20px rgba(0,0,0,.07);}
        .pass-card.parked{border-color:#86efac;}
        .pass-card-top{padding:16px 20px;display:flex;align-items:flex-start;justify-content:space-between;gap:12px;flex-wrap:wrap;}
        .pass-card-left{flex:1;min-width:0;}
        .pass-name{font-size:16px;font-weight:700;margin:0 0 2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
        .pass-meta{font-size:13px;color:#6b7280;margin:0 0 6px;}
        .pass-vehicle{font-size:14px;font-weight:600;display:flex;align-items:center;gap:5px;}
        .pass-card-right{text-align:right;flex-shrink:0;}
        .pass-type-badge{display:inline-block;padding:3px 10px;border-radius:12px;font-size:12px;font-weight:700;background:#ede9fe;color:#5b21b6;margin-bottom:6px;}
        .pass-status-row{display:flex;gap:6px;justify-content:flex-end;flex-wrap:wrap;}

        /* pills */
        .pill{display:inline-block;padding:3px 10px;border-radius:12px;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:.4px;}
        .pill-blue{background:#dbeafe;color:#1e40af;}
        .pill-green{background:#dcfce7;color:#166534;}
        .pill-gray{background:#f3f4f6;color:#374151;}
        .pill-red{background:#fee2e2;color:#991b1b;}
        .pill-yellow{background:#fef9c3;color:#854d0e;}
        .pill-orange{background:#ffedd5;color:#9a3412;}
        .pill-parked{background:#bbf7d0;color:#14532d;}
        .pill-away{background:#f3f4f6;color:#374151;}

        /* info strip */
        .pass-info-strip{background:#f9fafb;border-top:1px solid #f3f4f6;padding:10px 20px;display:flex;gap:20px;flex-wrap:wrap;}
        .pass-info-item{font-size:12px;color:#6b7280;}
        .pass-info-item strong{color:#111827;display:block;font-size:13px;}

        /* action area */
        .pass-action{padding:14px 20px;border-top:1px dashed #e5e7eb;background:#fafafa;}
        .pass-action-label{font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:.5px;color:#9ca3af;margin-bottom:8px;}
        .pass-action-row{display:flex;gap:8px;align-items:center;flex-wrap:wrap;}
        .pass-code-input{padding:10px 14px;border:1.5px solid #e5e7eb;border-radius:8px;font-size:15px;font-weight:700;letter-spacing:4px;outline:none;width:160px;text-transform:uppercase;transition:border .15s;}
        .pass-code-input:focus{border-color:#4f46e5;}
        .pass-code-input.checkout-mode:focus{border-color:#16a34a;}
        .pass-act-btn{padding:10px 20px;border-radius:8px;border:none;font-size:14px;font-weight:700;cursor:pointer;transition:all .15s;white-space:nowrap;}
        .pass-act-btn:disabled{opacity:.55;cursor:not-allowed;}
        .btn-checkin{background:#4f46e5;color:#fff;}
        .btn-checkin:hover:not(:disabled){background:#4338ca;}
        .btn-checkout{background:#16a34a;color:#fff;}
        .btn-checkout:hover:not(:disabled){background:#15803d;}
        .pass-action-feedback{font-size:13px;margin-top:8px;padding:6px 12px;border-radius:7px;}
        .feedback-ok{background:#dcfce7;color:#166534;}
        .feedback-err{background:#fee2e2;color:#991b1b;}

        /* history link */
        .pass-history-btn{font-size:12px;color:#4f46e5;cursor:pointer;background:none;border:none;padding:0;font-weight:600;text-decoration:underline;white-space:nowrap;}
        .pass-history-btn:hover{color:#4338ca;}

        /* divider */
        .pass-card-bottom{padding:10px 20px;display:flex;align-items:center;justify-content:space-between;border-top:1px solid #f3f4f6;background:#fff;}
        .pass-entries{font-size:12px;color:#6b7280;}
        .pass-entries strong{color:#374151;}

        /* ─── HISTORY DRAWER ─── */
        .history-overlay{position:fixed;inset:0;background:rgba(0,0,0,.45);z-index:50;display:flex;justify-content:flex-end;}
        .history-drawer{width:100%;max-width:460px;background:#fff;height:100vh;overflow-y:auto;display:flex;flex-direction:column;animation:slideIn .25s ease;}
        @keyframes slideIn{from{transform:translateX(100%);}to{transform:translateX(0);}}
        .history-header{padding:20px 24px;border-bottom:1px solid #f3f4f6;display:flex;align-items:center;justify-content:space-between;position:sticky;top:0;background:#fff;z-index:1;}
        .history-title{font-size:18px;font-weight:800;margin:0;}
        .history-close{width:32px;height:32px;border-radius:50%;border:1.5px solid #e5e7eb;background:#fff;cursor:pointer;font-size:18px;display:flex;align-items:center;justify-content:center;}
        .history-body{padding:20px 24px;flex:1;}
        .history-empty{text-align:center;padding:40px;color:#9ca3af;}
        .history-entry{background:#f9fafb;border:1px solid #e5e7eb;border-radius:12px;padding:14px 16px;margin-bottom:12px;}
        .history-entry-num{font-size:11px;font-weight:700;text-transform:uppercase;color:#9ca3af;margin-bottom:6px;}
        .history-row{display:flex;justify-content:space-between;font-size:13px;padding:3px 0;color:#374151;}
        .history-row span:first-child{color:#6b7280;}
        .history-dur{margin-top:6px;font-size:12px;font-weight:700;color:#4f46e5;background:#eef2ff;padding:3px 8px;border-radius:6px;display:inline-block;}

        /* responsive */
        @media(max-width:520px){
          .pass-card-top{flex-direction:column;}
          .pass-card-right{text-align:left;}
          .pass-status-row{justify-content:flex-start;}
          .pass-action-row{flex-direction:column;align-items:flex-start;}
          .pass-code-input{width:100%;}
          .pass-act-btn{width:100%;}
        }
      `}</style>

      {/* ── Header ── */}
      <div className="pass-header">
        <div>
          <h1 className="pass-title">🎫 Pass Bookings</h1>
        </div>
        <button className="pass-refresh" onClick={fetchPasses}>⟳ Refresh</button>
      </div>
      <p className="pass-sub">Manage check-ins and check-outs for monthly/weekly pass holders.</p>

      {/* ── Filters ── */}
      <div className="pass-filters">
        {[
          { key: "all", label: `All (${passes.length})`, cls: "active" },
          { key: "parked", label: `🟢 Currently Parked (${passes.filter(p => p.isCurrentlyParked).length})`, cls: "active-green" },
          { key: "away", label: `⚫ Away (${passes.filter(p => !p.isCurrentlyParked).length})`, cls: "active-gray" },
        ].map(f => (
          <button key={f.key}
            className={`pass-filter-btn ${filter === f.key ? f.cls : ""}`}
            onClick={() => setFilter(f.key as any)}>
            {f.label}
          </button>
        ))}
      </div>

      {/* ── States ── */}
      {loading && <div className="pass-loading"><div className="pass-spinner" /><span>Loading passes…</span></div>}
      {fetchError && <div className="pass-err">⚠ {fetchError}</div>}

      {!loading && !fetchError && filtered.length === 0 && (
        <div className="pass-empty">
          <div className="pass-empty-icon">🎫</div>
          <div style={{ fontWeight: 700, fontSize: 16, marginBottom: 4 }}>No passes found</div>
          <div style={{ fontSize: 13 }}>
            {filter !== "all" ? "Try switching the filter." : "No pass bookings yet."}
          </div>
        </div>
      )}

      {/* ── Pass Cards ── */}
      {!loading && (
        <div className="pass-grid">
          {filtered.map((pass) => {
            const isParked = pass.isCurrentlyParked;
            const isAction = actionLoading[pass.bookingId];
            const msg = actionMsg[pass.bookingId];
            const code = otpMap[pass.bookingId] || "";
            const isExpired = new Date() > new Date(pass.validTill);
            const isPaid = pass.paymentStatus === "paid";

            return (
              <div key={pass.bookingId} className={`pass-card ${isParked ? "parked" : ""}`}>

                {/* ── Top ── */}
                <div className="pass-card-top">
                  <div className="pass-card-left">
                    <div className="pass-name">{pass.name || "Walk-in Customer"}</div>
                    <div className="pass-meta">{pass.email || "—"}</div>
                    <div className="pass-vehicle">
                      {VEHICLE_ICON[pass.vehicleType] || "🚘"} {pass.vehicleNumber}
                      <span style={{ fontWeight: 400, color: "#9ca3af", fontSize: 12, marginLeft: 4 }}>
                        ({pass.vehicleType})
                      </span>
                    </div>
                  </div>
                  <div className="pass-card-right">
                    <div className="pass-type-badge">
                      {PASS_TYPE_LABEL[pass.passType] || pass.passType}
                    </div>
                    <div className="pass-status-row">
                      <span className={`pill ${STATUS_PILL[pass.status] || "pill-gray"}`}>
                        {pass.status}
                      </span>
                      <span className={`pill ${isPaid ? "pill-green" : "pill-yellow"}`}>
                        {pass.paymentStatus}
                      </span>
                      <span className={`pill ${isParked ? "pill-parked" : "pill-away"}`}>
                        {isParked ? "🟢 Parked" : "⚫ Away"}
                      </span>
                    </div>
                  </div>
                </div>

                {/* ── Info strip ── */}
                <div className="pass-info-strip">
                  <div className="pass-info-item">
                    <strong>{fmt(pass.validFrom)}</strong>
                    Valid From
                  </div>
                  <div className="pass-info-item">
                    <strong style={{ color: isExpired ? "#dc2626" : undefined }}>
                      {fmt(pass.validTill)}
                    </strong>
                    Valid Till {isExpired && <span style={{ color: "#dc2626", fontSize: 11 }}>(Expired)</span>}
                  </div>
                  {pass.lastEntry && (
                    <div className="pass-info-item">
                      <strong>{fmt(pass.lastEntry.checkInTime)}</strong>
                      Last Check-in
                    </div>
                  )}
                </div>

                {/* ── Action area ── */}
                {!isPaid ? (
                  <div className="pass-action">
                    <div className="pass-action-label">⚠ Payment pending — actions locked</div>
                  </div>
                ) : isExpired ? (
                  <div className="pass-action">
                    <div className="pass-action-label" style={{ color: "#dc2626" }}>
                      ⛔ Pass expired — no actions allowed
                    </div>
                  </div>
                ) : (
                  <div className="pass-action">
                    <div className="pass-action-label">
                      {isParked ? "🔴 Check-out customer — enter pass code" : "🟢 Check-in customer — enter pass code"}
                    </div>
                    <div className="pass-action-row">
                      <input
                        className={`pass-code-input ${isParked ? "checkout-mode" : ""}`}
                        placeholder="PASS CODE"
                        value={code}
                        maxLength={10}
                        onChange={(e) =>
                          setOtpMap(p => ({ ...p, [pass.bookingId]: e.target.value.toUpperCase() }))
                        }
                      />
                      {!isParked ? (
                        <button
                          className="pass-act-btn btn-checkin"
                          disabled={isAction || !code}
                          onClick={() => handleCheckin(pass.bookingId)}>
                          {isAction ? "Processing…" : "✅ Check In"}
                        </button>
                      ) : (
                        <button
                          className="pass-act-btn btn-checkout"
                          disabled={isAction || !code}
                          onClick={() => handleCheckout(pass.bookingId)}>
                          {isAction ? "Processing…" : "🚪 Check Out"}
                        </button>
                      )}
                    </div>
                    {msg && (
                      <div className={`pass-action-feedback ${msg.ok ? "feedback-ok" : "feedback-err"}`}>
                        {msg.ok ? "✅" : "⚠"} {msg.text}
                      </div>
                    )}
                  </div>
                )}

                {/* ── Bottom bar ── */}
                <div className="pass-card-bottom">
                  <div className="pass-entries">
                    Total entries: <strong>{pass.totalEntries}</strong>
                  </div>
                  <button className="pass-history-btn" onClick={() => openHistory(pass.bookingId)}>
                    📋 View History
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ══════════════════ HISTORY DRAWER ══════════════════ */}
      {history.open && (
        <div className="history-overlay" onClick={closeHistory}>
          <div className="history-drawer" onClick={(e) => e.stopPropagation()}>
            <div className="history-header">
              <h2 className="history-title">📋 Entry History</h2>
              <button className="history-close" onClick={closeHistory}>✕</button>
            </div>
            <div className="history-body">
              {history.loading ? (
                <div className="pass-loading"><div className="pass-spinner" /><span>Loading history…</span></div>
              ) : history.data.length === 0 ? (
                <div className="history-empty">
                  <div style={{ fontSize: 40, marginBottom: 10 }}>📭</div>
                  <div style={{ fontWeight: 600 }}>No entries yet</div>
                </div>
              ) : (
                <>
                  <div style={{ fontWeight: 600, fontSize: 13, color: "#6b7280", marginBottom: 16 }}>
                    {history.total} total {history.total === 1 ? "entry" : "entries"} recorded
                  </div>
                  {[...history.data].reverse().map((entry, i) => (
                    <div key={i} className="history-entry">
                      <div className="history-entry-num">Entry #{history.data.length - i}</div>
                      <div className="history-row">
                        <span>Check-in</span>
                        <span style={{ fontWeight: 600 }}>{fmt(entry.checkIn)}</span>
                      </div>
                      <div className="history-row">
                        <span>Check-out</span>
                        <span style={{ fontWeight: 600, color: entry.checkOut ? undefined : "#9ca3af" }}>
                          {entry.checkOut ? fmt(entry.checkOut) : "Still parked"}
                        </span>
                      </div>
                      {entry.durationMinutes !== null && (
                        <div style={{ marginTop: 6 }}>
                          <span className="history-dur">⏱ {fmtDur(entry.durationMinutes)}</span>
                        </div>
                      )}
                    </div>
                  ))}
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Pass;