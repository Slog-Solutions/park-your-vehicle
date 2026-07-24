import React, { useEffect, useState } from "react";
import api from "../../utils/api";
<<<<<<< HEAD
import { Ticket, RefreshCw, Layers3, CheckCircle, Clock, ShieldCheck, Car, LogIn, LogOut, Loader2, Sparkles, X } from "lucide-react";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "../ui/card";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { Dialog } from "../ui/dialog";
import { Input } from "../ui/input";

interface PassEntry {
  checkIn: string | null;
  checkOut: string | null;
  durationMinutes: number | null;
}

=======
import { RefreshCw, X, Clock, Car, Calendar, ChevronRight, History, CheckCircle, XCircle, AlertTriangle, Ticket, ArrowRight } from "lucide-react";

/* ─── types ─────────────────────────────────────────── */
interface PassEntry { checkIn: string | null; checkOut: string | null; durationMinutes: number | null; }
>>>>>>> origin/devops
interface Pass {
  bookingId: string; name: string; email: string; vehicleNumber: string; vehicleType: string;
  status: string; paymentStatus: string; isCurrentlyParked: boolean; action: "checkin" | "checkout";
  passCode: string; passType: string; validFrom: string; validTill: string;
  totalEntries: number; lastEntry: { checkInTime?: string; checkOutTime?: string } | null;
}
interface HistoryState { open: boolean; bookingId: string | null; loading: boolean; data: PassEntry[]; total: number; }

const fmt = (iso: string | null | undefined) => {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("en-IN", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
};
const fmtDur = (mins: number | null) => {
  if (mins === null || mins === undefined) return "—";
  const h = Math.floor(mins / 60), m = Math.round(mins % 60);
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
};

<<<<<<< HEAD
const Pass: React.FC = () => {
  const [passes, setPasses] = useState<Pass[]>([]);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState("");

  const [otpMap, setOtpMap] = useState<Record<string, string>>({});
  const [actionLoading, setActionLoading] = useState<Record<string, boolean>>({});
  const [actionMsg, setActionMsg] = useState<Record<string, { ok: boolean; text: string }>>({});

  const [history, setHistory] = useState<HistoryState>({
    open: false, bookingId: null, loading: false, data: [], total: 0,
  });

=======
const VEHICLE_ICON: Record<string, string> = { twoWheeler: "🛵", fourWheeler: "🚗", heavyWheeler: "🚛" };
const PASS_LABEL: Record<string, string> = { weekly: "Weekly Pass", monthly: "Monthly Pass" };

const statusConfig: Record<string, { bg: string; text: string; label: string }> = {
  accepted:  { bg: "bg-blue-50 dark:bg-blue-950/30",   text: "text-blue-700 dark:text-blue-400",   label: "Accepted" },
  active:    { bg: "bg-green-50 dark:bg-green-950/30", text: "text-green-700 dark:text-green-400", label: "Active" },
  completed: { bg: "bg-gray-100 dark:bg-gray-800",     text: "text-gray-600 dark:text-gray-400",   label: "Completed" },
  cancelled: { bg: "bg-red-50 dark:bg-red-950/30",     text: "text-red-700 dark:text-red-400",     label: "Cancelled" },
  pending:   { bg: "bg-yellow-50 dark:bg-yellow-950/30", text: "text-yellow-700 dark:text-yellow-400", label: "Pending" },
  overdue:   { bg: "bg-orange-50 dark:bg-orange-950/30", text: "text-orange-700 dark:text-orange-400", label: "Overdue" },
};

/* ═══════════════════════════════════════════════════════ COMPONENT ═══ */
const PassComponent: React.FC = () => {
  const [passes, setPasses] = useState<Pass[]>([]);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState("");
  const [otpMap, setOtpMap] = useState<Record<string, string>>({});
  const [actionLoading, setActionLoading] = useState<Record<string, boolean>>({});
  const [actionMsg, setActionMsg] = useState<Record<string, { ok: boolean; text: string }>>({});
  const [history, setHistory] = useState<HistoryState>({ open: false, bookingId: null, loading: false, data: [], total: 0 });
>>>>>>> origin/devops
  const [filter, setFilter] = useState<"all" | "parked" | "away">("all");

  const fetchPasses = async () => {
    setLoading(true); setFetchError("");
    try {
      const res = await api.get("/booking/seller/pass-booking-data");
      setPasses(res.data.bookings || []);
    } catch (err: any) {
      setFetchError(err?.response?.data?.message || "Failed to load passes.");
    } finally { setLoading(false); }
  };
  useEffect(() => { fetchPasses(); }, []);

  const handleCheckin = async (bookingId: string) => {
    const passCode = otpMap[bookingId]?.trim();
    if (!passCode) return setMsg(bookingId, false, "Enter the pass code.");
    setActionLoading(p => ({ ...p, [bookingId]: true }));
    try {
      const res = await api.post("/booking/seller/pass-check-in", { bookingId, passCode });
      setMsg(bookingId, true, res.data.message || "Check-in successful!");
      setOtpMap(p => ({ ...p, [bookingId]: "" }));
      fetchPasses();
    } catch (err: any) { setMsg(bookingId, false, err?.response?.data?.message || "Check-in failed."); }
    finally { setActionLoading(p => ({ ...p, [bookingId]: false })); }
  };

  const handleCheckout = async (bookingId: string) => {
    const passCode = otpMap[bookingId]?.trim();
    if (!passCode) return setMsg(bookingId, false, "Enter the pass code.");
    setActionLoading(p => ({ ...p, [bookingId]: true }));
    try {
      const res = await api.post("/booking/seller/pass-check-out", { bookingId, passCode });
      setMsg(bookingId, true, res.data.message || "Check-out successful!");
      setOtpMap(p => ({ ...p, [bookingId]: "" }));
      fetchPasses();
    } catch (err: any) { setMsg(bookingId, false, err?.response?.data?.message || "Check-out failed."); }
    finally { setActionLoading(p => ({ ...p, [bookingId]: false })); }
  };

  const setMsg = (id: string, ok: boolean, text: string) => setActionMsg(p => ({ ...p, [id]: { ok, text } }));

  const openHistory = async (bookingId: string) => {
    setHistory({ open: true, bookingId, loading: true, data: [], total: 0 });
    try {
      const res = await api.get(`/booking/seller/pass-history/${bookingId}`);
      setHistory(h => ({ ...h, loading: false, data: res.data.history || [], total: res.data.totalEntries || 0 }));
    } catch { setHistory(h => ({ ...h, loading: false })); }
  };
  const closeHistory = () => setHistory({ open: false, bookingId: null, loading: false, data: [], total: 0 });

<<<<<<< HEAD
  const closeHistory = () =>
    setHistory({ open: false, bookingId: null, loading: false, data: [], total: 0 });

=======
>>>>>>> origin/devops
  const filtered = passes.filter(p => {
    if (filter === "parked") return p.isCurrentlyParked;
    if (filter === "away") return !p.isCurrentlyParked;
    return true;
  });

<<<<<<< HEAD
  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[400px] text-slate-400 gap-3">
        <Loader2 className="w-8 h-8 text-rose-500 animate-spin" />
        <p className="text-sm font-semibold">Loading pass subscriptions...</p>
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-12">
      {/* Header Banner */}
      <div className="glass-panel rounded-3xl p-6 sm:p-8 shadow-xl border border-white/60 dark:border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
        <div className="flex items-center space-x-4">
          <div className="w-14 h-14 rounded-2xl bg-gradient-to-tr from-purple-600 to-indigo-500 text-white flex items-center justify-center shadow-lg shadow-purple-500/25 flex-shrink-0">
            <Ticket className="w-7 h-7" />
          </div>
          <div>
            <div className="flex items-center gap-2 mb-1">
              <Badge variant="purple">Pass Subscriptions</Badge>
              <Sparkles className="w-3.5 h-3.5 text-purple-500" />
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">
              Pass Holder Access
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 font-medium mt-0.5">
              Verify pass codes for checking in and checking out weekly or monthly pass holders
            </p>
          </div>
        </div>

        <Button variant="glass" onClick={fetchPasses} className="gap-2">
          <RefreshCw className="w-4 h-4 text-purple-500" /> Refresh
        </Button>
      </div>

      {/* Filter Tabs */}
      <div className="flex items-center space-x-2">
        <button
          onClick={() => setFilter("all")}
          className={`px-4 py-2 rounded-2xl text-xs font-bold transition-all border ${
            filter === "all"
              ? "bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-slate-900 shadow-md"
              : "glass-card text-slate-600 dark:text-slate-300 border-white/50 dark:border-white/10"
          }`}
        >
          All Passes ({passes.length})
        </button>
        <button
          onClick={() => setFilter("parked")}
          className={`px-4 py-2 rounded-2xl text-xs font-bold transition-all border ${
            filter === "parked"
              ? "bg-emerald-600 text-white border-emerald-600 shadow-md shadow-emerald-500/20"
              : "glass-card text-slate-600 dark:text-slate-300 border-white/50 dark:border-white/10"
          }`}
        >
          Parked Now ({passes.filter(p => p.isCurrentlyParked).length})
        </button>
        <button
          onClick={() => setFilter("away")}
          className={`px-4 py-2 rounded-2xl text-xs font-bold transition-all border ${
            filter === "away"
              ? "bg-slate-700 text-white border-slate-700 shadow-md"
              : "glass-card text-slate-600 dark:text-slate-300 border-white/50 dark:border-white/10"
          }`}
        >
          Away ({passes.filter(p => !p.isCurrentlyParked).length})
        </button>
      </div>

      {fetchError && (
        <div className="p-4 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-rose-600 text-xs font-semibold">
          {fetchError}
        </div>
      )}

      {filtered.length === 0 ? (
        <Card variant="glass" className="text-center py-16">
          <Ticket className="w-12 h-12 text-purple-500/60 mx-auto mb-3" />
          <h3 className="text-base font-bold text-slate-900 dark:text-white">No pass holders found</h3>
          <p className="text-xs text-slate-400 mt-1">There are no passes matching your selected filter.</p>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {filtered.map((p) => {
            const isLoading = actionLoading[p.bookingId] || false;
            const msg = actionMsg[p.bookingId];

            return (
              <Card key={p.bookingId} variant="glass" className="flex flex-col justify-between space-y-4">
                <div>
                  {/* Top Bar */}
                  <div className="flex items-start justify-between gap-3 mb-3">
                    <div>
                      <h3 className="text-base font-extrabold text-slate-900 dark:text-white truncate">
                        {p.name}
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">{p.email}</p>
                    </div>
                    <div className="flex flex-col items-end space-y-1">
                      <Badge variant="purple">{p.passType || "Pass"}</Badge>
                      <Badge variant={p.isCurrentlyParked ? "success" : "default"}>
                        {p.isCurrentlyParked ? "Parked" : "Away"}
                      </Badge>
                    </div>
                  </div>

                  {/* Vehicle details */}
                  <div className="p-3.5 rounded-2xl bg-slate-100/70 dark:bg-slate-900/60 border border-slate-200/50 dark:border-slate-800/60 flex items-center justify-between mb-4">
                    <div className="flex items-center space-x-2">
                      <Car className="w-5 h-5 text-purple-500" />
                      <span className="text-sm font-extrabold text-slate-900 dark:text-white uppercase tracking-wider">
                        {p.vehicleNumber}
                      </span>
                    </div>
                    <span className="text-xs font-semibold text-slate-500 capitalize">{p.vehicleType}</span>
                  </div>

                  {/* Dates validity */}
                  <div className="grid grid-cols-2 gap-3 text-xs mb-4">
                    <div className="p-3 rounded-2xl bg-white/60 dark:bg-slate-900/40 border border-slate-200/40 dark:border-slate-800/40">
                      <span className="text-[10px] font-bold text-slate-400 uppercase">Valid From</span>
                      <p className="font-bold text-slate-900 dark:text-white mt-0.5">{fmt(p.validFrom)}</p>
                    </div>
                    <div className="p-3 rounded-2xl bg-white/60 dark:bg-slate-900/40 border border-slate-200/40 dark:border-slate-800/40">
                      <span className="text-[10px] font-bold text-slate-400 uppercase">Valid Until</span>
                      <p className="font-bold text-slate-900 dark:text-white mt-0.5">{fmt(p.validTill)}</p>
                    </div>
                  </div>
                </div>

                {/* OTP Action Area */}
                <div className="pt-3 border-t border-slate-200/60 dark:border-slate-800/80 space-y-3">
                  <div className="flex items-center space-x-3">
                    <Input
                      placeholder="Pass Code"
                      value={otpMap[p.bookingId] || ""}
                      onChange={(e) => setOtpMap((prev) => ({ ...prev, [p.bookingId]: e.target.value }))}
                      className="font-mono uppercase text-center font-bold tracking-widest text-base"
                    />

                    {p.action === "checkin" ? (
                      <Button
                        variant="primary"
                        onClick={() => handleCheckin(p.bookingId)}
                        isLoading={isLoading}
                        className="whitespace-nowrap"
                      >
                        <LogIn className="w-4 h-4 mr-1.5" /> Check In
                      </Button>
                    ) : (
                      <Button
                        variant="success"
                        onClick={() => handleCheckout(p.bookingId)}
                        isLoading={isLoading}
                        className="whitespace-nowrap"
                      >
                        <LogOut className="w-4 h-4 mr-1.5" /> Check Out
                      </Button>
                    )}
                  </div>

                  {msg && (
                    <p className={`text-xs font-semibold p-2 rounded-xl text-center ${msg.ok ? "bg-emerald-500/10 text-emerald-600" : "bg-rose-500/10 text-rose-600"}`}>
                      {msg.text}
                    </p>
                  )}

                  <div className="flex items-center justify-between pt-2">
                    <span className="text-xs text-slate-400 font-medium">Total Entries: <strong>{p.totalEntries}</strong></span>
                    <button
                      onClick={() => openHistory(p.bookingId)}
                      className="text-xs font-bold text-purple-600 dark:text-purple-400 hover:underline"
                    >
                      View Entry Logs
                    </button>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* History Drawer Modal */}
      <Dialog isOpen={history.open} onClose={closeHistory} title="Pass Entry Logs">
        {history.loading ? (
          <div className="text-center text-slate-400 py-8 text-sm">Loading entry history...</div>
        ) : history.data.length === 0 ? (
          <div className="text-center text-slate-400 py-8 text-sm">No entry logs registered yet.</div>
        ) : (
          <div className="space-y-3 max-h-96 overflow-y-auto pr-1">
            {history.data.map((entry, idx) => (
              <div key={idx} className="p-4 rounded-2xl glass-card border border-slate-200/50 dark:border-slate-800/50 space-y-2">
                <div className="flex items-center justify-between text-xs font-bold text-slate-900 dark:text-white">
                  <span>Check In: {fmt(entry.checkIn)}</span>
                  <span>Check Out: {fmt(entry.checkOut)}</span>
                </div>
                <Badge variant="purple" className="text-[10px]">
                  Duration: {fmtDur(entry.durationMinutes)}
                </Badge>
              </div>
            ))}
=======
  /* ── loading ── */
  if (loading) return (
    <div className="min-h-[300px] flex flex-col items-center justify-center gap-3 text-gray-500">
      <div className="w-10 h-10 border-[3px] border-gray-200 border-t-violet-500 rounded-full animate-spin" />
      <span className="text-sm font-medium">Loading passes…</span>
    </div>
  );

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-violet-500 to-violet-600 flex items-center justify-center shadow-lg shadow-violet-500/20 flex-shrink-0">
            <Ticket className="w-6 h-6 text-white" />
          </div>
          <div>
            <h2 className="text-2xl font-extrabold text-gray-900 dark:text-white">Pass Bookings</h2>
            <p className="text-sm text-gray-500 dark:text-gray-400">Manage check-ins and check-outs for monthly/weekly pass holders</p>
          </div>
        </div>
        <button
          onClick={fetchPasses}
          className="flex items-center gap-2 px-4 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm font-semibold text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-750 transition-colors shadow-sm"
        >
          <RefreshCw className="w-4 h-4" /> Refresh
        </button>
      </div>

      {/* Error */}
      {fetchError && (
        <div className="bg-red-50 dark:bg-red-950/20 border border-red-200 dark:border-red-900/50 rounded-xl p-4 flex items-center gap-3 text-red-600 dark:text-red-400">
          <XCircle className="w-5 h-5 flex-shrink-0" />
          <span className="text-sm font-medium">{fetchError}</span>
        </div>
      )}

      {/* Summary stats */}
      {passes.length > 0 && (
        <div className="grid grid-cols-3 gap-3">
          {[
            { label: "Total Passes", value: passes.length, cls: "bg-violet-50 dark:bg-violet-950/20 text-violet-700 dark:text-violet-400 border border-violet-100 dark:border-violet-900/40" },
            { label: "Currently Parked", value: passes.filter(p => p.isCurrentlyParked).length, cls: "bg-green-50 dark:bg-green-950/20 text-green-700 dark:text-green-400 border border-green-100 dark:border-green-900/40" },
            { label: "Away", value: passes.filter(p => !p.isCurrentlyParked).length, cls: "bg-gray-50 dark:bg-gray-800 text-gray-600 dark:text-gray-400 border border-gray-200 dark:border-gray-700" },
          ].map(({ label, value, cls }) => (
            <div key={label} className={`${cls} rounded-2xl p-4 text-center shadow-sm`}>
              <div className="text-2xl font-black">{value}</div>
              <div className="text-xs font-semibold mt-0.5 opacity-75">{label}</div>
            </div>
          ))}
        </div>
      )}

      {/* Filter tabs */}
      <div className="flex gap-2 flex-wrap">
        {[
          { key: "all", label: `All (${passes.length})` },
          { key: "parked", label: `🟢 Parked (${passes.filter(p => p.isCurrentlyParked).length})` },
          { key: "away", label: `⚫ Away (${passes.filter(p => !p.isCurrentlyParked).length})` },
        ].map(f => (
          <button
            key={f.key}
            onClick={() => setFilter(f.key as any)}
            className={`px-4 py-2.5 rounded-full text-xs font-bold border transition-all ${
              filter === f.key
                ? "bg-violet-600 text-white border-violet-600 shadow-md shadow-violet-500/20"
                : "bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300 hover:border-violet-300 dark:hover:border-violet-700"
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {/* Empty */}
      {!fetchError && filtered.length === 0 && (
        <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-2xl p-16 text-center">
          <div className="w-16 h-16 mx-auto mb-4 rounded-2xl bg-violet-50 dark:bg-violet-950/20 flex items-center justify-center">
            <Ticket className="w-7 h-7 text-violet-400" />
          </div>
          <h3 className="text-lg font-bold text-gray-750 dark:text-gray-250">No passes found</h3>
          <p className="text-sm text-gray-400 mt-1">{filter !== "all" ? "Try switching the filter." : "No pass bookings yet."}</p>
        </div>
      )}

      {/* Pass Cards */}
      <div className="grid gap-4">
        {filtered.map((pass) => {
          const isParked = pass.isCurrentlyParked;
          const isAction = actionLoading[pass.bookingId];
          const msg = actionMsg[pass.bookingId];
          const code = otpMap[pass.bookingId] || "";
          const isExpired = new Date() > new Date(pass.validTill);
          const isPaid = pass.paymentStatus === "paid";
          const sc = statusConfig[pass.status] || statusConfig.completed;

          return (
            <div
              key={pass.bookingId}
              className={`bg-white dark:bg-gray-900 border-2 rounded-2xl overflow-hidden shadow-sm transition-all duration-200 ${
                isParked ? "border-green-400 dark:border-green-600 shadow-md shadow-green-500/5" : "border-gray-200 dark:border-gray-800"
              }`}
            >
              {/* Parked indicator strip */}
              {isParked && (
                <div className="bg-gradient-to-r from-green-500 to-emerald-500 px-5 py-1.5 flex items-center gap-2">
                  <div className="w-2 h-2 rounded-full bg-white animate-pulse" />
                  <span className="text-white text-[10px] font-extrabold tracking-wider uppercase">Currently Parked</span>
                </div>
              )}

              {/* Top section */}
              <div className="p-5 flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-1">
                    <span className="text-xl">{VEHICLE_ICON[pass.vehicleType] || "🚘"}</span>
                    <h3 className="text-base font-extrabold text-gray-900 dark:text-white truncate">{pass.name || "Walk-in Customer"}</h3>
                  </div>
                  <p className="text-xs text-gray-500 dark:text-gray-400 mb-3">{pass.email || "—"}</p>
                  <div className="flex items-center gap-1.5 bg-gray-50 dark:bg-gray-800 border border-gray-100 dark:border-gray-700/50 rounded-xl px-3.5 py-1.5 w-fit">
                    <Car className="w-3.5 h-3.5 text-gray-500 dark:text-gray-400" />
                    <span className="text-sm font-black text-gray-800 dark:text-gray-200 tracking-wider">{pass.vehicleNumber}</span>
                    <span className="text-xs text-gray-400">({pass.vehicleType})</span>
                  </div>
                </div>

                <div className="flex flex-col items-start sm:items-end gap-2 flex-shrink-0">
                  <span className="bg-violet-100 dark:bg-violet-900/40 text-violet-700 dark:text-violet-300 text-xs font-bold px-3 py-1 rounded-full">
                    {PASS_LABEL[pass.passType] || pass.passType}
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    <span className={`${sc.bg} ${sc.text} text-[10px] font-bold px-2.5 py-0.5 rounded-full uppercase tracking-wide`}>{sc.label}</span>
                    <span className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full uppercase tracking-wide ${
                      isPaid ? "bg-green-50 dark:bg-green-950/20 text-green-700 dark:text-green-400" : "bg-yellow-50 dark:bg-yellow-950/20 text-yellow-700 dark:text-yellow-400"
                    }`}>
                      {pass.paymentStatus}
                    </span>
                  </div>
                </div>
              </div>

              {/* Info strip */}
              <div className="border-t border-b border-gray-100 dark:border-gray-800 bg-gray-50 dark:bg-gray-800/40 px-5 py-3 flex flex-wrap gap-4 md:gap-8">
                <div>
                  <div className="text-[10px] text-gray-400 dark:text-gray-500 uppercase tracking-wider font-semibold mb-0.5">Valid From</div>
                  <div className="text-xs font-semibold text-gray-700 dark:text-gray-200">{fmt(pass.validFrom)}</div>
                </div>
                <div>
                  <div className="text-[10px] text-gray-400 dark:text-gray-500 uppercase tracking-wider font-semibold mb-0.5">Valid Till</div>
                  <div className={`text-xs font-semibold ${isExpired ? "text-red-600 dark:text-red-400" : "text-gray-700 dark:text-gray-200"}`}>
                    {fmt(pass.validTill)} {isExpired && <span className="bg-red-50 dark:bg-red-950/30 text-red-600 dark:text-red-400 px-1.5 py-0.5 rounded text-[9px] font-extrabold ml-1">EXPIRED</span>}
                  </div>
                </div>
                {pass.lastEntry && (
                  <div>
                    <div className="text-[10px] text-gray-400 dark:text-gray-500 uppercase tracking-wider font-semibold mb-0.5">Last Check-in</div>
                    <div className="text-xs font-semibold text-gray-700 dark:text-gray-200">{fmt(pass.lastEntry.checkInTime)}</div>
                  </div>
                )}
              </div>

              {/* Action area */}
              <div className="px-5 py-4 bg-white dark:bg-gray-900">
                {!isPaid ? (
                  <div className="flex items-center gap-2 bg-yellow-50 dark:bg-yellow-950/20 border border-yellow-200 dark:border-yellow-900/40 rounded-xl px-4 py-3">
                    <AlertTriangle className="w-4 h-4 text-yellow-600 dark:text-yellow-500 flex-shrink-0" />
                    <span className="text-sm font-semibold text-yellow-700 dark:text-yellow-400">Payment pending — actions locked</span>
                  </div>
                ) : isExpired ? (
                  <div className="flex items-center gap-2 bg-red-50 dark:bg-red-950/20 border border-red-200 dark:border-red-900/50 rounded-xl px-4 py-3">
                    <XCircle className="w-4 h-4 text-red-600 dark:text-red-500 flex-shrink-0" />
                    <span className="text-sm font-bold text-red-700 dark:text-red-400">PASS EXPIRED — NO ACTIONS ALLOWED</span>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                      {isParked ? "🔴 Check-out customer — enter pass code" : "🟢 Check-in customer — enter pass code"}
                    </div>
                    <div className="flex gap-3 flex-wrap">
                      <input
                        className={`flex-1 min-w-[140px] px-4 py-3 border-2 rounded-xl text-lg font-black tracking-[6px] text-center uppercase outline-none transition-all bg-gray-50 dark:bg-gray-800 text-gray-900 dark:text-white ${
                          isParked
                            ? "border-gray-200 dark:border-gray-700 focus:border-green-400 dark:focus:border-green-500"
                            : "border-gray-200 dark:border-gray-700 focus:border-violet-400 dark:focus:border-violet-500"
                        } focus:ring-2 ${isParked ? "focus:ring-green-500/10" : "focus:ring-violet-500/10"}`}
                        placeholder="PASS CODE"
                        value={code}
                        maxLength={10}
                        onChange={(e) => setOtpMap(p => ({ ...p, [pass.bookingId]: e.target.value.toUpperCase() }))}
                      />
                      {!isParked ? (
                        <button
                          disabled={isAction || !code}
                          onClick={() => handleCheckin(pass.bookingId)}
                          className="flex items-center gap-2 px-5 py-3 bg-violet-600 hover:bg-violet-700 disabled:opacity-40 disabled:cursor-not-allowed text-white text-sm font-bold rounded-xl transition-all shadow-md shadow-violet-600/10"
                        >
                          <CheckCircle className="w-4 h-4" />
                          {isAction ? "Processing…" : "Check In"}
                        </button>
                      ) : (
                        <button
                          disabled={isAction || !code}
                          onClick={() => handleCheckout(pass.bookingId)}
                          className="flex items-center gap-2 px-5 py-3 bg-green-600 hover:bg-green-700 disabled:opacity-40 disabled:cursor-not-allowed text-white text-sm font-bold rounded-xl transition-all shadow-md shadow-green-600/10"
                        >
                          <ArrowRight className="w-4 h-4" />
                          {isAction ? "Processing…" : "Check Out"}
                        </button>
                      )}
                    </div>
                    {msg && (
                      <div className={`flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold ${
                        msg.ok ? "bg-green-50 dark:bg-green-950/20 text-green-700 dark:text-green-400" : "bg-red-50 dark:bg-red-950/20 text-red-700 dark:text-red-400"
                      }`}>
                        {msg.ok ? <CheckCircle className="w-4 h-4" /> : <XCircle className="w-4 h-4" />}
                        {msg.text}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Bottom bar */}
              <div className="px-5 py-3.5 bg-gray-50 dark:bg-gray-800/40 border-t border-gray-150 dark:border-gray-800 flex items-center justify-between">
                <div className="flex items-center gap-1.5 text-xs text-gray-500 dark:text-gray-450">
                  <Clock className="w-3.5 h-3.5" />
                  <span>Total entries: <strong className="text-gray-700 dark:text-gray-200">{pass.totalEntries}</strong></span>
                </div>
                <button
                  onClick={() => openHistory(pass.bookingId)}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-violet-600 dark:text-violet-400 hover:bg-gray-50 dark:hover:bg-gray-750 transition-colors shadow-sm"
                >
                  <History className="w-3.5 h-3.5" />
                  View History
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* History Drawer */}
      {history.open && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-sm" onClick={closeHistory}>
          <div
            className="w-full max-w-md bg-white dark:bg-gray-900 h-full overflow-y-auto shadow-2xl flex flex-col border-l border-gray-200 dark:border-gray-800"
            style={{ animation: "slideIn 0.25s ease" }}
            onClick={e => e.stopPropagation()}
          >
            <style>{`@keyframes slideIn{from{transform:translateX(100%)}to{transform:translateX(0)}}`}</style>
            {/* Drawer header */}
            <div className="sticky top-0 bg-white dark:bg-gray-900 border-b border-gray-100 dark:border-gray-800 px-6 py-4 flex items-center justify-between z-10">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-violet-100 dark:bg-violet-950/30 flex items-center justify-center">
                  <History className="w-4 h-4 text-violet-600 dark:text-violet-400" />
                </div>
                <div>
                  <h2 className="text-lg font-extrabold text-gray-900 dark:text-white">Entry History</h2>
                  <p className="text-xs text-gray-400 mt-0.5">{history.total} entries</p>
                </div>
              </div>
              <button
                onClick={closeHistory}
                className="w-9 h-9 rounded-full border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-800 flex items-center justify-center hover:bg-red-50 dark:hover:bg-red-950/20 hover:border-red-300 dark:hover:border-red-900/50 hover:text-red-500 transition-colors text-gray-500 dark:text-gray-400"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 p-6">
              {history.loading ? (
                <div className="flex flex-col items-center justify-center gap-3 py-16 text-gray-400">
                  <div className="w-8 h-8 border-2 border-gray-200 border-t-violet-500 rounded-full animate-spin" />
                  <span className="text-sm">Loading history…</span>
                </div>
              ) : history.data.length === 0 ? (
                <div className="text-center py-16">
                  <div className="text-5xl mb-4">📭</div>
                  <p className="font-semibold text-gray-500">No entries yet</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {[...history.data].reverse().map((entry, i) => (
                    <div key={i} className="bg-gray-50 dark:bg-gray-800/50 border border-gray-150 dark:border-gray-800 rounded-2xl p-4 shadow-sm">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-gray-400 dark:text-gray-500 mb-3">Entry #{history.data.length - i}</div>
                      <div className="space-y-2">
                        <div className="flex justify-between items-center text-sm">
                          <span className="text-gray-500 dark:text-gray-405">Check-in</span>
                          <span className="font-semibold text-gray-800 dark:text-gray-200">{fmt(entry.checkIn)}</span>
                        </div>
                        <div className="flex justify-between items-center text-sm">
                          <span className="text-gray-500 dark:text-gray-405">Check-out</span>
                          <span className={`font-semibold ${entry.checkOut ? "text-gray-800 dark:text-gray-200" : "text-gray-400"}`}>
                            {entry.checkOut ? fmt(entry.checkOut) : "Still parked"}
                          </span>
                        </div>
                        {entry.durationMinutes !== null && (
                          <div className="mt-2 inline-flex items-center gap-1.5 bg-violet-50 dark:bg-violet-950/20 text-violet-750 dark:text-violet-400 text-xs font-bold px-2.5 py-1 rounded-lg">
                            <Clock className="w-3 h-3" />
                            {fmtDur(entry.durationMinutes)}
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
>>>>>>> origin/devops
          </div>
        )}
      </Dialog>
    </div>
  );
};

export default PassComponent;