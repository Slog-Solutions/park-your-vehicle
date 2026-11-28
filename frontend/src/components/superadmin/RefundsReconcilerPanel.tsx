import { useCallback, useEffect, useRef, useState } from "react";
import api from "../../utils/api";
import {
  MdAutorenew,
  MdCheckCircle,
  MdOutlineAssignmentReturn,
  MdOutlineGavel,
  MdOutlineHistory,
  MdOutlineRefresh,
  MdOutlineWarning,
  MdPause,
  MdPayment,
  MdPlayArrow,
  MdSchedule,
  MdShield,
  MdVisibility,
} from "react-icons/md";
import { DataTable, ColumnDef, KPIGrid, StatsCard } from "./common";

interface RefundRecipient {
  userId?: string | null;
  name: string;
  email?: string | null;
  phone?: string | null;
  upiVpa?: string | null;
  method?: string;
}

export interface RefundAuditRecord {
  _id: string;
  bookingDeleted?: boolean;
  bookingId?: string | null;
  razorpayPaymentId?: string | null;
  razorpayOrderId?: string | null;
  razorpayRefundId?: string | null;
  recipient: RefundRecipient;
  parkingSpace?: {
    _id: string;
    title: string;
    city?: string | null;
    parkingId?: string | null;
  } | null;
  totalPaid: number;
  refundAmount: number;
  refundPercent: number;
  retainedAmount: number;
  refundStatus: string;
  source: string;
  sourceLabel: string;
  reasonCode: string;
  reasonLabel: string;
  initiatorName: string;
  initiatorRole: string;
  reasonMessage: string;
  cancelReason?: string | null;
  requestedAt: string;
  processedAt?: string | null;
  cancelledAt?: string | null;
  rawBooking?: any;
}

interface ReconcilerRunSummary {
  _id?: string;
  trigger: "cron" | "manual";
  triggeredBy?: { name?: string; email?: string } | null;
  status: "running" | "completed" | "failed";
  startedAt: string;
  finishedAt?: string | null;
  durationMs?: number;
  ordersScanned?: number;
  qrBookingsScanned?: number;
  counts?: {
    rescued?: number;
    refunded?: number;
    skipped?: number;
    failed?: number;
    expired?: number;
  };
  error?: string | null;
}

interface ReconcilerEventRecord {
  _id: string;
  runId?: string | null;
  trigger: "cron" | "manual";
  flow: "order" | "qr" | "fine_qr";
  outcome: "refunded" | "rescued" | "skipped" | "failed";
  reasonCode: string;
  reason: string;
  occurrences?: number;
  bookingId?: string | null;
  parkingSpaceTitle?: string | null;
  customerName?: string | null;
  customerEmail?: string | null;
  customerPhone?: string | null;
  upiVpa?: string | null;
  razorpayOrderId?: string | null;
  razorpayPaymentId?: string | null;
  razorpayQrId?: string | null;
  razorpayRefundId?: string | null;
  amount?: number;
  refundStatus?: string | null;
  occurredAt: string;
  lastOccurredAt: string;
}

interface RefundsReconcilerPanelProps {
  searchQuery: string;
  parkingSpaceId: string;
  userId: string;
  startDate: string;
  endDate: string;
  refreshKey: number;
  payments: any[];
  paymentsLoading: boolean;
  ledgerColumns: ColumnDef<any>[];
  onInspectBooking: (booking: any) => void;
  onInitiateManualRefund: (booking: any) => void;
  onRefreshLedger: () => void;
}

const AUTO_REFRESH_SECONDS = 60;

const SOURCE_OPTIONS = [
  { id: "all", label: "All Sources" },
  { id: "reconciler", label: "Auto-Reconciler" },
  { id: "webhook_late_capture", label: "Late-Capture Webhook" },
  { id: "admin", label: "SuperAdmin" },
  { id: "seller", label: "Seller / Host" },
  { id: "buyer", label: "Buyer Cancel" },
  { id: "partner", label: "Partner API" },
  { id: "gateway", label: "Razorpay Gateway" },
];

const STATUS_OPTIONS = [
  { id: "all", label: "All Statuses" },
  { id: "processed", label: "Processed" },
  { id: "pending", label: "Pending" },
  { id: "failed", label: "Failed" },
];

const SOURCE_BADGE_CLASSES: Record<string, string> = {
  reconciler: "bg-indigo-100 text-indigo-800 border-indigo-200",
  webhook_late_capture: "bg-cyan-100 text-cyan-800 border-cyan-200",
  admin: "bg-purple-100 text-purple-800 border-purple-200",
  seller: "bg-amber-100 text-amber-800 border-amber-200",
  buyer: "bg-sky-100 text-sky-800 border-sky-200",
  partner: "bg-teal-100 text-teal-800 border-teal-200",
  gateway: "bg-emerald-100 text-emerald-800 border-emerald-200",
  other: "bg-gray-100 text-gray-700 border-gray-200",
};

const REFUND_STATUS_CLASSES: Record<string, string> = {
  processed: "bg-emerald-100 text-emerald-800 border-emerald-200",
  pending: "bg-amber-100 text-amber-800 border-amber-200",
  failed: "bg-rose-100 text-rose-800 border-rose-200",
  not_applicable: "bg-gray-100 text-gray-600 border-gray-200",
};

const OUTCOME_CLASSES: Record<string, string> = {
  refunded: "bg-rose-100 text-rose-800 border-rose-200",
  rescued: "bg-emerald-100 text-emerald-800 border-emerald-200",
  skipped: "bg-amber-100 text-amber-800 border-amber-200",
  failed: "bg-red-100 text-red-800 border-red-200",
};

const formatStamp = (value?: string | null): string => {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
  });
};

export default function RefundsReconcilerPanel({
  searchQuery,
  parkingSpaceId,
  userId,
  startDate,
  endDate,
  refreshKey,
  payments,
  paymentsLoading,
  ledgerColumns,
  onInspectBooking,
  onInitiateManualRefund,
  onRefreshLedger,
}: RefundsReconcilerPanelProps) {
  const [viewMode, setViewMode] = useState<"audit" | "reconciler" | "manual">("audit");

  const [refundStatusFilter, setRefundStatusFilter] = useState("all");
  const [refundSourceFilter, setRefundSourceFilter] = useState("all");
  const [refundPage, setRefundPage] = useState(1);
  const [refundLimit, setRefundLimit] = useState(10);

  const [outcomeFilter, setOutcomeFilter] = useState<"all" | "refunded" | "rescued" | "skipped" | "failed">("all");
  const [eventPage, setEventPage] = useState(1);
  const [eventLimit, setEventLimit] = useState(15);
  const [showRunHistory, setShowRunHistory] = useState(false);

  const [loading, setLoading] = useState(false);
  const [runningSweep, setRunningSweep] = useState(false);
  const [sweepNotice, setSweepNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<Date | null>(null);

  const [autoRefreshEnabled, setAutoRefreshEnabled] = useState(true);
  const [countdown, setCountdown] = useState(AUTO_REFRESH_SECONDS);

  const [summary, setSummary] = useState({
    totalRefundCases: 0,
    totalRefundAmount: 0,
    processedCount: 0,
    pendingCount: 0,
    failedCount: 0,
    reconcilerCount: 0,
    reconcilerAmount: 0,
    deletedOrphanCount: 0,
  });
  const [refunds, setRefunds] = useState<RefundAuditRecord[]>([]);
  const [refundPagination, setRefundPagination] = useState({
    page: 1,
    limit: 10,
    totalRecords: 0,
    totalPages: 1,
  });

  const [latestRun, setLatestRun] = useState<ReconcilerRunSummary | null>(null);
  const [recentRuns, setRecentRuns] = useState<ReconcilerRunSummary[]>([]);
  const [outcomeCounts, setOutcomeCounts] = useState({
    all: 0,
    refunded: 0,
    rescued: 0,
    skipped: 0,
    failed: 0,
  });
  const [events, setEvents] = useState<ReconcilerEventRecord[]>([]);
  const [eventPagination, setEventPagination] = useState({
    page: 1,
    limit: 15,
    totalRecords: 0,
    totalPages: 1,
  });
  const [workerRunning, setWorkerRunning] = useState(false);

  const fetchData = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const params = new URLSearchParams({
        refundPage: String(refundPage),
        refundLimit: String(refundLimit),
        eventPage: String(eventPage),
        eventLimit: String(eventLimit),
        refundStatus: refundStatusFilter,
        refundSource: refundSourceFilter,
        reconcilerOutcome: outcomeFilter,
      });
      if (searchQuery.trim()) params.append("search", searchQuery.trim());
      if (parkingSpaceId) params.append("parkingSpaceId", parkingSpaceId);
      if (userId) params.append("userId", userId);
      if (startDate) params.append("startDate", startDate);
      if (endDate) params.append("endDate", endDate);

      const res = await api.get(`/payment/admin/refunds-reconciler?${params.toString()}`);
      const payload: any = res.data || {};
      if (payload.summary) {
        setSummary((prev) => ({
          ...prev,
          ...payload.summary,
        }));
      }
      setRefunds(payload.refunds || []);
      if (payload.refundPagination) setRefundPagination(payload.refundPagination);
      if (payload.reconciler) {
        setLatestRun(payload.reconciler.latestRun || null);
        setRecentRuns(payload.reconciler.recentRuns || []);
        setOutcomeCounts(
          payload.reconciler.outcomeCounts || {
            all: 0,
            refunded: 0,
            rescued: 0,
            skipped: 0,
            failed: 0,
          }
        );
        setEvents(payload.reconciler.events || []);
        if (payload.reconciler.eventPagination) {
          setEventPagination(payload.reconciler.eventPagination);
        }
        setWorkerRunning(Boolean(payload.reconciler.workerState?.isRunning));
      }
      setLastSyncedAt(new Date());
      setCountdown(AUTO_REFRESH_SECONDS);
    } catch (err: any) {
      setErrorMsg(
        err?.response?.data?.message ||
          "Failed to load refunds & reconciler audit logs."
      );
    } finally {
      setLoading(false);
    }
  }, [
    refundPage,
    refundLimit,
    eventPage,
    eventLimit,
    refundStatusFilter,
    refundSourceFilter,
    outcomeFilter,
    searchQuery,
    parkingSpaceId,
    userId,
    startDate,
    endDate,
  ]);

  useEffect(() => {
    fetchData();
  }, [fetchData, refreshKey]);

  const fetchRef = useRef(fetchData);
  fetchRef.current = fetchData;

  useEffect(() => {
    if (!autoRefreshEnabled) return;
    const timer = window.setInterval(() => {
      setCountdown((prev) => {
        if (prev <= 1) {
          fetchRef.current();
          return AUTO_REFRESH_SECONDS;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [autoRefreshEnabled]);

  const handleManualRefresh = () => {
    fetchData();
    onRefreshLedger();
  };

  const handleRunReconcilerNow = async () => {
    setRunningSweep(true);
    setSweepNotice(null);
    setErrorMsg(null);
    try {
      const res = await api.post("/payment/admin/reconcile");
      const data: any = res.data || {};
      if (data.alreadyRunning) {
        setSweepNotice("A reconciler sweep is already running in the background; showing latest state.");
      } else if (data.run) {
        const c = data.run.counts || {};
        setSweepNotice(
          `Reconciler sweep completed in ${data.run.durationMs || 0}ms — scanned ${
            data.run.ordersScanned || 0
          } order(s) & ${data.run.qrBookingsScanned || 0} QR(s): ${
            c.refunded || 0
          } refunded, ${c.rescued || 0} rescued, ${c.skipped || 0} skipped, ${
            c.failed || 0
          } error(s).`
        );
      }
      await fetchData();
      onRefreshLedger();
    } catch (err: any) {
      setErrorMsg(
        err?.response?.data?.message || "Failed to trigger reconciler sweep."
      );
    } finally {
      setRunningSweep(false);
    }
  };

  const refundAuditColumns: ColumnDef<RefundAuditRecord>[] = [
    {
      header: "Refund / Gateway IDs",
      accessorKey: "_id",
      cell: (item) => (
        <div className="flex flex-col space-y-0.5 min-w-[145px]">
          <div className="flex items-center gap-1.5">
            <span className="font-mono font-bold text-gray-900 text-xs">
              {item.bookingId ? `#${item.bookingId.slice(-8).toUpperCase()}` : "ORPHAN"}
            </span>
            {item.bookingDeleted && (
              <span className="px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 text-[9px] font-bold uppercase">
                Deleted Booking
              </span>
            )}
          </div>
          {item.razorpayRefundId ? (
            <span
              className="text-[10px] font-mono font-bold text-emerald-700 truncate max-w-[165px]"
              title={item.razorpayRefundId}
            >
              {item.razorpayRefundId}
            </span>
          ) : (
            <span className="text-[10px] text-gray-400 italic">No Gateway Refund ID</span>
          )}
          {item.razorpayPaymentId && (
            <span
              className="text-[10px] font-mono text-purple-700 truncate max-w-[165px]"
              title={item.razorpayPaymentId}
            >
              Pay: {item.razorpayPaymentId}
            </span>
          )}
        </div>
      ),
    },
    {
      header: "Refunded To (Customer)",
      accessorKey: "recipient",
      cell: (item) => (
        <div className="flex flex-col space-y-0.5 min-w-[160px]">
          <span className="font-bold text-gray-900 text-xs truncate max-w-[175px]">
            {item.recipient?.name || "Customer"}
          </span>
          <span className="text-[11px] text-gray-600 truncate max-w-[175px]">
            {item.recipient?.email || "No email"}
          </span>
          <div className="flex items-center gap-1.5 flex-wrap text-[10px] text-gray-500 font-mono">
            <span>{item.recipient?.phone || "No phone"}</span>
            {item.recipient?.upiVpa && (
              <span className="px-1.5 py-0.5 rounded bg-sky-50 text-sky-700 border border-sky-200">
                {item.recipient.upiVpa}
              </span>
            )}
          </div>
          {item.parkingSpace?.title && (
            <span className="text-[10px] text-gray-500 truncate max-w-[175px]">
              Facility: {item.parkingSpace.title}
            </span>
          )}
        </div>
      ),
    },
    {
      header: "Refund Amount",
      accessorKey: "refundAmount",
      align: "right",
      cell: (item) => (
        <div className="flex flex-col items-end space-y-0.5 min-w-[100px]">
          <span className="font-extrabold text-rose-700 text-xs font-mono">
            ₹{Number(item.refundAmount || 0).toFixed(2)}
          </span>
          <span className="text-[10px] font-semibold text-gray-600">
            {item.refundPercent}% of ₹{Number(item.totalPaid || 0).toFixed(2)}
          </span>
          {item.retainedAmount > 0 && (
            <span className="text-[9px] text-amber-700 font-mono">
              Retained: ₹{item.retainedAmount.toFixed(2)}
            </span>
          )}
        </div>
      ),
    },
    {
      header: "When (Initiated & Processed)",
      accessorKey: "requestedAt",
      cell: (item) => (
        <div className="flex flex-col space-y-0.5 min-w-[155px] text-[11px]">
          <div>
            <span className="text-gray-400 text-[10px] uppercase font-bold block">Initiated</span>
            <span className="text-gray-800 font-medium">{formatStamp(item.requestedAt)}</span>
          </div>
          <div>
            <span className="text-gray-400 text-[10px] uppercase font-bold block">Processed</span>
            <span className={item.processedAt ? "text-emerald-700 font-medium" : "text-amber-600 italic"}>
              {item.processedAt ? formatStamp(item.processedAt) : "Awaiting confirmation"}
            </span>
          </div>
        </div>
      ),
    },
    {
      header: "Initiated By & Reason (Why)",
      accessorKey: "reasonLabel",
      cell: (item) => (
        <div className="flex flex-col space-y-1 max-w-[300px]">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span
              className={`px-2 py-0.5 rounded-md border text-[10px] font-bold uppercase ${
                SOURCE_BADGE_CLASSES[item.source] || SOURCE_BADGE_CLASSES.other
              }`}
            >
              {item.sourceLabel}
            </span>
            <span className="text-[10px] font-mono text-gray-500">
              {item.reasonCode}
            </span>
          </div>
          <span className="text-[11px] font-bold text-gray-800">
            {item.reasonLabel}
            {item.initiatorName ? ` • By ${item.initiatorName}` : ""}
          </span>
          <p
            className="text-[11px] text-gray-600 leading-snug line-clamp-2"
            title={item.reasonMessage}
          >
            {item.reasonMessage}
          </p>
        </div>
      ),
    },
    {
      header: "Status & Audit",
      accessorKey: "refundStatus",
      align: "center",
      cell: (item) => (
        <div className="flex flex-col items-center gap-1.5 min-w-[100px]">
          <span
            className={`px-2.5 py-0.5 rounded-full border text-[10px] font-bold uppercase ${
              REFUND_STATUS_CLASSES[item.refundStatus] || REFUND_STATUS_CLASSES.pending
            }`}
          >
            {item.refundStatus || "pending"}
          </span>
          {item.rawBooking ? (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onInspectBooking(item.rawBooking);
              }}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[10px] font-semibold transition-colors"
            >
              <MdVisibility className="text-xs" />
              <span>360° Audit</span>
            </button>
          ) : (
            <span className="text-[9px] text-gray-400">Logged via Reconciler</span>
          )}
        </div>
      ),
    },
  ];

  const reconcilerEventColumns: ColumnDef<ReconcilerEventRecord>[] = [
    {
      header: "When",
      accessorKey: "lastOccurredAt",
      cell: (ev) => (
        <div className="flex flex-col space-y-0.5 min-w-[145px] text-[11px]">
          <span className="font-semibold text-gray-800">{formatStamp(ev.lastOccurredAt)}</span>
          {ev.occurrences && ev.occurrences > 1 ? (
            <span className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-700 bg-amber-50 border border-amber-200 px-1.5 py-0.5 rounded w-fit">
              Seen {ev.occurrences}x (first: {formatStamp(ev.occurredAt)})
            </span>
          ) : (
            <span className="text-[10px] text-gray-400 uppercase font-semibold">
              Trigger: {ev.trigger || "cron"}
            </span>
          )}
        </div>
      ),
    },
    {
      header: "Outcome & Flow",
      accessorKey: "outcome",
      cell: (ev) => (
        <div className="flex flex-col space-y-1 min-w-[115px]">
          <span
            className={`px-2 py-0.5 rounded-full border text-[10px] font-bold uppercase w-fit ${
              OUTCOME_CLASSES[ev.outcome] || OUTCOME_CLASSES.skipped
            }`}
          >
            {ev.outcome}
          </span>
          <span className="text-[10px] font-mono text-gray-500 uppercase">
            Flow: {ev.flow}
          </span>
        </div>
      ),
    },
    {
      header: "To Whom & Facility",
      accessorKey: "customerName",
      cell: (ev) => (
        <div className="flex flex-col space-y-0.5 min-w-[155px]">
          <span className="text-xs font-bold text-gray-900 truncate max-w-[170px]">
            {ev.customerName || ev.upiVpa || "Unknown / Unlinked"}
          </span>
          {(ev.customerEmail || ev.customerPhone) && (
            <span className="text-[10px] text-gray-500 font-mono truncate max-w-[170px]">
              {ev.customerEmail || ev.customerPhone}
            </span>
          )}
          {ev.upiVpa && (
            <span className="text-[10px] font-mono text-sky-700 truncate max-w-[170px]">
              UPI: {ev.upiVpa}
            </span>
          )}
          {ev.parkingSpaceTitle && (
            <span className="text-[10px] text-gray-500 truncate max-w-[170px]">
              {ev.parkingSpaceTitle}
            </span>
          )}
        </div>
      ),
    },
    {
      header: "Gateway IDs & Amount",
      accessorKey: "amount",
      cell: (ev) => (
        <div className="flex flex-col space-y-0.5 min-w-[155px] font-mono text-[10px]">
          <span className="text-xs font-extrabold text-gray-900">
            ₹{Number(ev.amount || 0).toFixed(2)}
          </span>
          {ev.bookingId && (
            <span className="text-gray-700">Booking: #{String(ev.bookingId).slice(-8).toUpperCase()}</span>
          )}
          {ev.razorpayPaymentId && (
            <span className="text-purple-700 truncate max-w-[175px]" title={ev.razorpayPaymentId}>
              Pay: {ev.razorpayPaymentId}
            </span>
          )}
          {ev.razorpayRefundId && (
            <span className="text-emerald-700 font-bold truncate max-w-[175px]" title={ev.razorpayRefundId}>
              Refund: {ev.razorpayRefundId}
            </span>
          )}
          {(ev.razorpayQrId || ev.razorpayOrderId) && (
            <span
              className="text-gray-500 truncate max-w-[175px]"
              title={ev.razorpayQrId || ev.razorpayOrderId || ""}
            >
              Ref: {ev.razorpayQrId || ev.razorpayOrderId}
            </span>
          )}
        </div>
      ),
    },
    {
      header: "Why / Reason & Error Detail",
      accessorKey: "reason",
      cell: (ev) => (
        <div className="flex flex-col space-y-1 max-w-[340px]">
          <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 font-mono text-[10px] w-fit">
            {ev.reasonCode}
          </span>
          <p className="text-[11px] text-gray-700 leading-snug break-words">
            {ev.reason}
          </p>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      {/* Reconciler Live Control Header */}
      <div className="bg-gradient-to-r from-slate-900 via-slate-800 to-indigo-950 text-white rounded-2xl p-4 sm:p-5 border border-slate-700 shadow-sm space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-rose-500/20 border border-rose-400/30 text-rose-300 flex items-center justify-center text-xl shrink-0">
              <MdOutlineGavel />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h4 className="text-sm font-bold text-white tracking-wide">
                  Refunds Audit & Orphan Payment Reconciler Console
                </h4>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-400/30">
                  Cron Every 5m
                </span>
                {workerRunning && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/20 text-amber-300 border border-amber-400/30 animate-pulse">
                    Sweep Running…
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-300 mt-0.5">
                Track who received each refund, when it was initiated/processed, why it happened, and every background reconciler action without checking raw server logs.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => setAutoRefreshEnabled((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
                autoRefreshEnabled
                  ? "bg-emerald-500/15 border-emerald-400/40 text-emerald-200 hover:bg-emerald-500/25"
                  : "bg-slate-700/70 border-slate-600 text-slate-300 hover:bg-slate-700"
              }`}
              title="Toggle 1-minute auto refresh"
            >
              {autoRefreshEnabled ? (
                <MdPause className="text-sm" />
              ) : (
                <MdPlayArrow className="text-sm" />
              )}
              <span>
                {autoRefreshEnabled ? `Auto-sync: ${countdown}s` : "Auto-sync paused"}
              </span>
            </button>

            <button
              type="button"
              onClick={handleManualRefresh}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-white text-xs font-semibold transition-colors disabled:opacity-50"
            >
              <MdOutlineRefresh className={`text-sm ${loading ? "animate-spin" : ""}`} />
              <span>Refresh</span>
            </button>

            <button
              type="button"
              onClick={handleRunReconcilerNow}
              disabled={runningSweep}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold shadow-xs transition-colors disabled:opacity-50"
            >
              <MdAutorenew className={`text-sm ${runningSweep ? "animate-spin" : ""}`} />
              <span>{runningSweep ? "Running Reconciler..." : "Run Reconciler Now"}</span>
            </button>
          </div>
        </div>

        {/* Last Reconciler Run Summary Strip */}
        <div className="pt-2.5 border-t border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11px] text-slate-300">
          <div className="flex items-center gap-3 flex-wrap">
            <span className="inline-flex items-center gap-1 text-slate-200 font-semibold">
              <MdSchedule className="text-sky-300" />
              Latest Sweep:{" "}
              {latestRun?.startedAt ? formatStamp(latestRun.startedAt) : "Awaiting first run"}
            </span>
            {latestRun && (
              <>
                <span className="px-2 py-0.5 rounded bg-white/10 text-slate-200 font-mono">
                  {latestRun.trigger?.toUpperCase()} • {latestRun.durationMs || 0}ms
                </span>
                <span>
                  Scanned: <strong>{latestRun.ordersScanned || 0}</strong> orders ·{" "}
                  <strong>{latestRun.qrBookingsScanned || 0}</strong> QRs
                </span>
                <span className="text-rose-300 font-semibold">
                  {latestRun.counts?.refunded || 0} refunded
                </span>
                <span className="text-emerald-300 font-semibold">
                  {latestRun.counts?.rescued || 0} rescued
                </span>
                <span className="text-amber-300 font-semibold">
                  {latestRun.counts?.skipped || 0} skipped
                </span>
                <span className="text-red-300 font-semibold">
                  {latestRun.counts?.failed || 0} errors
                </span>
              </>
            )}
          </div>
          <div className="flex items-center gap-3">
            {lastSyncedAt && (
              <span className="text-[10px] text-slate-400">
                UI synced {lastSyncedAt.toLocaleTimeString()}
              </span>
            )}
            <button
              type="button"
              onClick={() => setShowRunHistory((v) => !v)}
              className="text-[11px] font-semibold text-sky-300 hover:text-sky-200 underline"
            >
              {showRunHistory ? "Hide Run History" : `Run History (${recentRuns.length})`}
            </button>
          </div>
        </div>

        {showRunHistory && recentRuns.length > 0 && (
          <div className="bg-slate-950/60 border border-white/10 rounded-xl p-3 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2 text-[11px]">
            {recentRuns.map((run, idx) => (
              <div
                key={run._id || idx}
                className="p-2.5 rounded-lg bg-white/5 border border-white/10 flex flex-col gap-1"
              >
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-white">
                    {formatStamp(run.startedAt)}
                  </span>
                  <span className="px-1.5 py-0.5 rounded bg-white/10 text-[10px] uppercase font-mono">
                    {run.trigger} • {run.status}
                  </span>
                </div>
                <div className="text-slate-300 flex items-center gap-2 flex-wrap text-[10px]">
                  <span>Orders: {run.ordersScanned || 0}</span>
                  <span>QRs: {run.qrBookingsScanned || 0}</span>
                  <span className="text-rose-300">Ref: {run.counts?.refunded || 0}</span>
                  <span className="text-emerald-300">Resc: {run.counts?.rescued || 0}</span>
                  <span className="text-amber-300">Skip: {run.counts?.skipped || 0}</span>
                  <span className="text-red-300">Err: {run.counts?.failed || 0}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {sweepNotice && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-xl px-4 py-2.5 text-xs flex items-center gap-2">
          <MdCheckCircle className="text-emerald-600 text-base shrink-0" />
          <span>{sweepNotice}</span>
        </div>
      )}

      {errorMsg && (
        <div className="bg-rose-50 border border-rose-200 text-rose-900 rounded-xl px-4 py-2.5 text-xs flex items-center gap-2">
          <MdOutlineWarning className="text-rose-600 text-base shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* KPI Row */}
      <KPIGrid cols={4}>
        <StatsCard
          title="Total Refunded"
          value={`₹${(summary.totalRefundAmount ?? 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
          subValue={`${summary.totalRefundCases ?? 0} refund case(s)`}
          icon={<MdOutlineAssignmentReturn />}
          color="red"
          onClick={() => setViewMode("audit")}
          isActive={viewMode === "audit"}
        />
        <StatsCard
          title="Refund Pipeline Status"
          value={`${summary.processedCount ?? 0} Processed`}
          subValue={`${summary.pendingCount ?? 0} pending · ${summary.failedCount ?? 0} failed`}
          icon={<MdCheckCircle />}
          color="emerald"
        />
        <StatsCard
          title="Reconciler Auto-Refunds"
          value={`₹${(summary.reconcilerAmount ?? 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
          subValue={`${summary.reconcilerCount ?? 0} auto-refund(s)${summary.deletedOrphanCount ? ` (${summary.deletedOrphanCount} orphan)` : ""}`}
          icon={<MdAutorenew />}
          color="indigo"
          onClick={() => {
            setViewMode("audit");
            setRefundSourceFilter("reconciler");
            setRefundPage(1);
          }}
        />
        <StatsCard
          title="Reconciler Activity Feed"
          value={`${outcomeCounts?.all ?? 0} Events`}
          subValue={`${outcomeCounts?.rescued ?? 0} rescued · ${outcomeCounts?.skipped ?? 0} skipped · ${outcomeCounts?.failed ?? 0} errors`}
          icon={<MdOutlineHistory />}
          color="amber"
          onClick={() => setViewMode("reconciler")}
          isActive={viewMode === "reconciler"}
        />
      </KPIGrid>

      {/* Sub-view Switcher inside Refunds & Chargebacks */}
      <div className="bg-white border border-gray-200 rounded-2xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2 overflow-x-auto">
          <button
            type="button"
            onClick={() => setViewMode("audit")}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-colors whitespace-nowrap flex items-center gap-1.5 ${
              viewMode === "audit"
                ? "bg-rose-600 text-white shadow-xs"
                : "text-gray-600 hover:bg-gray-100"
            }`}
          >
            <MdOutlineAssignmentReturn className="text-sm" />
            <span>Initiated Refunds & Reasons ({refundPagination.totalRecords})</span>
          </button>

          <button
            type="button"
            onClick={() => setViewMode("reconciler")}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-colors whitespace-nowrap flex items-center gap-1.5 ${
              viewMode === "reconciler"
                ? "bg-indigo-600 text-white shadow-xs"
                : "text-gray-600 hover:bg-gray-100"
            }`}
          >
            <MdAutorenew className="text-sm" />
            <span>Reconciler Sweep Events ({outcomeCounts.all})</span>
          </button>

          <button
            type="button"
            onClick={() => setViewMode("manual")}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-colors whitespace-nowrap flex items-center gap-1.5 ${
              viewMode === "manual"
                ? "bg-slate-800 text-white shadow-xs"
                : "text-gray-600 hover:bg-gray-100"
            }`}
          >
            <MdPayment className="text-sm" />
            <span>Initiate Manual Refund</span>
          </button>
        </div>

        <span className="text-[11px] text-gray-500 flex items-center gap-1">
          <MdShield className="text-indigo-500" />
          Global console search & facility/user/date filters apply here
        </span>
      </div>

      {/* VIEW 1: INITIATED REFUNDS & REASONS AUDIT */}
      {viewMode === "audit" && (
        <div className="space-y-3">
          <div className="bg-white border border-gray-200 rounded-2xl p-3.5 flex flex-col gap-2.5">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-[10px] font-bold uppercase text-gray-400 mr-1">
                Initiator:
              </span>
              {SOURCE_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    setRefundSourceFilter(opt.id);
                    setRefundPage(1);
                  }}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors ${
                    refundSourceFilter === opt.id
                      ? "bg-indigo-600 text-white"
                      : "bg-gray-100 text-gray-600 hover:bg-gray-200"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-[10px] font-bold uppercase text-gray-400 mr-1">
                Status:
              </span>
              {STATUS_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    setRefundStatusFilter(opt.id);
                    setRefundPage(1);
                  }}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors ${
                    refundStatusFilter === opt.id
                      ? "bg-rose-600 text-white"
                      : "bg-gray-100 text-gray-600 hover:bg-gray-200"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <DataTable
            key="refund-audit-table"
            columns={refundAuditColumns}
            data={refunds}
            isLoading={loading}
            emptyMessage="No refunded or refund-pending transactions found for the current filters."
            onRowClick={(item) => {
              if (item.rawBooking) onInspectBooking(item.rawBooking);
            }}
            currentPage={refundPagination.page}
            totalPages={refundPagination.totalPages}
            totalCount={refundPagination.totalRecords}
            pageSize={refundLimit}
            onPageChange={(p) => setRefundPage(p)}
            onPageSizeChange={(s) => {
              setRefundLimit(s);
              setRefundPage(1);
            }}
          />
        </div>
      )}

      {/* VIEW 2: RECONCILER ACTIVITY & SWEEP LOG */}
      {viewMode === "reconciler" && (
        <div className="space-y-3">
          <div className="bg-white border border-gray-200 rounded-2xl p-3.5 flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-1.5 flex-wrap">
              {(
                [
                  { id: "all", label: `All Events (${outcomeCounts.all})` },
                  { id: "refunded", label: `Auto-Refunded (${outcomeCounts.refunded})` },
                  { id: "rescued", label: `Rescued -> Paid (${outcomeCounts.rescued})` },
                  { id: "skipped", label: `Skipped (${outcomeCounts.skipped})` },
                  { id: "failed", label: `Gateway / Errors (${outcomeCounts.failed})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setOutcomeFilter(tab.id);
                    setEventPage(1);
                  }}
                  className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition-colors ${
                    outcomeFilter === tab.id
                      ? "bg-indigo-600 text-white"
                      : "bg-gray-100 text-gray-700 hover:bg-gray-200"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            <span className="text-[11px] text-gray-500">
              Repeated skipped/error checks for the same ID are grouped with a repeat count &amp; latest timestamp.
            </span>
          </div>

          <DataTable
            key="reconciler-events-table"
            columns={reconcilerEventColumns}
            data={events}
            isLoading={loading}
            emptyMessage="No reconciler sweep events recorded yet. Click 'Run Reconciler Now' or wait for the next 5-minute sweep."
            currentPage={eventPagination.page}
            totalPages={eventPagination.totalPages}
            totalCount={eventPagination.totalRecords}
            pageSize={eventLimit}
            onPageChange={(p) => setEventPage(p)}
            onPageSizeChange={(s) => {
              setEventLimit(s);
              setEventPage(1);
            }}
          />
        </div>
      )}

      {/* VIEW 3: INITIATE MANUAL REFUND (Preserved Paid-Transactions Table) */}
      {viewMode === "manual" && (
        <div className="space-y-3">
          <div className="bg-rose-50 border border-rose-200 rounded-2xl p-4 flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-rose-100 text-rose-600 flex items-center justify-center text-lg shrink-0">
              <MdOutlineGavel />
            </div>
            <div>
              <h4 className="text-xs font-bold text-rose-900 uppercase tracking-wider">
                Manual Refund & Dispute Execution
              </h4>
              <p className="text-xs text-rose-700">
                Select any paid transaction below to issue an immediate full administrative refund back to the customer&apos;s UPI/card.
              </p>
            </div>
          </div>

          <DataTable
            key="manual-refund-table"
            columns={[
              ...ledgerColumns.slice(0, 6),
              {
                header: "Refund Control",
                align: "center",
                cell: (item) => (
                  <button
                    type="button"
                    disabled={
                      item.paymentStatus === "refunded" || item.status === "refunded"
                    }
                    onClick={(e) => {
                      e.stopPropagation();
                      onInitiateManualRefund(item);
                    }}
                    className="px-3 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:bg-gray-200 disabled:text-gray-400 text-white text-xs font-semibold transition-colors"
                  >
                    {item.paymentStatus === "refunded" ? "Refunded" : "Initiate Refund"}
                  </button>
                ),
              },
            ]}
            data={payments}
            isLoading={paymentsLoading}
            emptyMessage="No transactions available for refund inspection."
          />
        </div>
      )}
    </div>
  );
}
