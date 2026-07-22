import React, { useEffect, useState } from "react";
import api from "../../utils/api";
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

  const [filter, setFilter] = useState<"all" | "parked" | "away">("all");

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

  const filtered = passes.filter(p => {
    if (filter === "parked") return p.isCurrentlyParked;
    if (filter === "away") return !p.isCurrentlyParked;
    return true;
  });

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
          </div>
        )}
      </Dialog>
    </div>
  );
};

export default Pass;