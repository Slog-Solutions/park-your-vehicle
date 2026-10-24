import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Car,
  Phone,
  User,
  X,
  RefreshCw,
  Loader2,
  Clock,
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  Hash,
} from 'lucide-react';
import api from '../../../utils/api';

// ─── Types ────────────────────────────────────────────────────────────────────

interface BookingInfo {
  bookingId: string;
  customerName: string;
  vehicleNumber: string;
  contactNumber: string;
  vehicleType: string;
  vehicleModel: string;
  status: string;
  startTime: string | null;
  endTime: string | null;
  isPass: boolean;
  passType: string | null;
  bookingType: string;
}

interface Slot {
  slotName: string;
  index: number;
  status: 'available' | 'booked' | 'reserved' | 'overdue';
  bookingInfo: BookingInfo | null;
}

interface SlotGridData {
  spaceId: string;
  title: string;
  totalSpots: number;
  availableSpots: number;
  columns: number;
  slots: Slot[];
  summary: {
    total: number;
    booked: number;
    reserved: number;
    available: number;
  };
}

interface Props {
  spaceId: string;
  spaceTitle: string;
  onClose: () => void;
}

// ─── Helper ───────────────────────────────────────────────────────────────────

function formatTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function formatDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString([], { day: 'numeric', month: 'short' });
}

// ─── Slot Cell ────────────────────────────────────────────────────────────────

const STATUS_CONFIG = {
  available: {
    bg: 'bg-emerald-50 dark:bg-emerald-950/40',
    border: 'border-emerald-300 dark:border-emerald-700',
    text: 'text-emerald-700 dark:text-emerald-400',
    hover: 'hover:bg-emerald-100 dark:hover:bg-emerald-900/60 hover:scale-105',
    icon: CheckCircle2,
    label: 'Free',
    dot: 'bg-emerald-400',
  },
  booked: {
    bg: 'bg-red-50 dark:bg-red-950/40',
    border: 'border-red-400 dark:border-red-700',
    text: 'text-red-700 dark:text-red-400',
    hover: 'hover:bg-red-100 dark:hover:bg-red-900/60 hover:scale-105 hover:shadow-md',
    icon: Car,
    label: 'Occupied',
    dot: 'bg-red-500',
  },
  reserved: {
    bg: 'bg-indigo-50 dark:bg-indigo-950/40',
    border: 'border-indigo-400 dark:border-indigo-700',
    text: 'text-indigo-700 dark:text-indigo-400',
    hover: 'hover:bg-indigo-100 dark:hover:bg-indigo-900/60 hover:scale-105 hover:shadow-md',
    icon: ShieldCheck,
    label: 'Reserved',
    dot: 'bg-indigo-500',
  },
  overdue: {
    bg: 'bg-orange-50 dark:bg-orange-950/40',
    border: 'border-orange-500 dark:border-orange-700',
    text: 'text-orange-700 dark:text-orange-400',
    hover: 'hover:bg-orange-100 dark:hover:bg-orange-900/60 hover:scale-105 hover:shadow-md',
    icon: AlertTriangle,
    label: 'Overdue',
    dot: 'bg-orange-500',
  },
} as const;

type SlotStatus = keyof typeof STATUS_CONFIG;

interface SlotCellProps {
  slot: Slot;
  onClick: (slot: Slot) => void;
  isSelected: boolean;
}

function SlotCell({ slot, onClick, isSelected }: SlotCellProps) {
  const status = (slot.status as SlotStatus) in STATUS_CONFIG ? (slot.status as SlotStatus) : 'available';
  const cfg = STATUS_CONFIG[status];
  const Icon = cfg.icon;

  return (
    <button
      id={`slot-cell-${slot.slotName}`}
      onClick={() => slot.status !== 'available' && onClick(slot)}
      className={[
        'relative flex flex-col items-center justify-center rounded-xl border-2 transition-all duration-200',
        'w-full aspect-square min-w-[48px] max-w-[88px]',
        cfg.bg,
        cfg.border,
        isSelected ? 'ring-2 ring-offset-1 ring-teal-500 scale-110 shadow-lg z-10' : 'shadow-sm',
        slot.status !== 'available' ? `cursor-pointer ${cfg.hover}` : 'cursor-default',
        'p-1',
      ].join(' ')}
      aria-label={`Slot ${slot.slotName} - ${cfg.label}`}
    >
      {/* Status dot */}
      <span className={`absolute top-1.5 right-1.5 w-2 h-2 rounded-full ${cfg.dot} ${slot.status === 'available' ? 'animate-pulse' : ''}`} />

      {/* Icon */}
      <Icon className={`h-4 w-4 sm:h-5 sm:w-5 mb-0.5 ${cfg.text}`} />

      {/* Slot name */}
      <span className={`text-[10px] sm:text-xs font-bold leading-none ${cfg.text}`}>
        {slot.slotName}
      </span>

      {/* Vehicle number preview */}
      {slot.bookingInfo?.vehicleNumber && slot.bookingInfo.vehicleNumber !== 'N/A' && (
        <span className={`mt-0.5 text-[8px] sm:text-[10px] leading-none font-mono truncate w-full text-center px-0.5 ${cfg.text} opacity-80`}>
          {slot.bookingInfo.vehicleNumber}
        </span>
      )}
    </button>
  );
}

// ─── Detail Panel ─────────────────────────────────────────────────────────────

function SlotDetailPanel({ slot, onClose }: { slot: Slot; onClose: () => void }) {
  const status = (slot.status as SlotStatus) in STATUS_CONFIG ? (slot.status as SlotStatus) : 'available';
  const cfg = STATUS_CONFIG[status];
  const info = slot.bookingInfo!;

  return (
    <div className="rounded-2xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 shadow-xl overflow-hidden">
      {/* Header */}
      <div className={`flex items-center justify-between px-4 py-3 ${cfg.bg} border-b ${cfg.border}`}>
        <div className="flex items-center gap-2">
          <span className={`w-3 h-3 rounded-full ${cfg.dot}`} />
          <span className={`font-bold text-sm ${cfg.text}`}>Slot {slot.slotName} — {cfg.label}</span>
        </div>
        <button
          id="slot-detail-close-btn"
          onClick={onClose}
          className="p-1 rounded-lg text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Body */}
      <div className="p-4 space-y-3">
        <Row icon={User} label="Customer" value={info.customerName} />
        <Row icon={Hash} label="Vehicle No." value={info.vehicleNumber} mono />
        <Row icon={Phone} label="Contact" value={info.contactNumber} />
        <Row icon={Car} label="Vehicle" value={`${info.vehicleType}${info.vehicleModel ? ' · ' + info.vehicleModel : ''}`} />

        {/* Time row */}
        <div className="mt-1 pt-2 border-t border-gray-100 dark:border-gray-800">
          <div className="flex gap-2">
            <div className="flex-1 rounded-lg bg-gray-50 dark:bg-gray-800 px-3 py-2">
              <p className="text-[10px] text-gray-500 dark:text-gray-400 uppercase tracking-wide mb-0.5">Check-in</p>
              <p className="text-xs font-semibold text-gray-800 dark:text-white">{formatDate(info.startTime)} {formatTime(info.startTime)}</p>
            </div>
            {info.endTime && (
              <div className="flex-1 rounded-lg bg-gray-50 dark:bg-gray-800 px-3 py-2">
                <p className="text-[10px] text-gray-500 dark:text-gray-400 uppercase tracking-wide mb-0.5">Check-out</p>
                <p className="text-xs font-semibold text-gray-800 dark:text-white">{formatDate(info.endTime)} {formatTime(info.endTime)}</p>
              </div>
            )}
          </div>
        </div>

        {/* Badges */}
        <div className="flex flex-wrap gap-2 pt-1">
          {info.isPass && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-violet-100 dark:bg-violet-900/40 text-violet-700 dark:text-violet-300 text-[10px] font-semibold uppercase tracking-wide">
              <ShieldCheck className="h-3 w-3" /> {info.passType || 'Pass'}
            </span>
          )}
          {info.bookingType === 'walkin' && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300 text-[10px] font-semibold uppercase tracking-wide">
              Walk-in
            </span>
          )}
          <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wide ${cfg.bg} ${cfg.text}`}>
            {info.status}
          </span>
        </div>
      </div>
    </div>
  );
}

function Row({
  icon: Icon,
  label,
  value,
  mono = false,
}: {
  icon: React.ElementType;
  label: string;
  value: string;
  mono?: boolean;
}) {
  return (
    <div className="flex items-center gap-2.5">
      <span className="flex-shrink-0 w-7 h-7 rounded-lg bg-gray-100 dark:bg-gray-800 flex items-center justify-center">
        <Icon className="h-3.5 w-3.5 text-gray-500 dark:text-gray-400" />
      </span>
      <div className="min-w-0">
        <p className="text-[10px] text-gray-400 dark:text-gray-500 leading-none">{label}</p>
        <p className={`text-sm font-semibold text-gray-900 dark:text-white truncate ${mono ? 'font-mono' : ''}`}>{value}</p>
      </div>
    </div>
  );
}

// ─── Main Component ────────────────────────────────────────────────────────────

export default function ParkingSlotGrid({ spaceId, spaceTitle, onClose }: Props) {
  const [data, setData] = useState<SlotGridData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedSlot, setSelectedSlot] = useState<Slot | null>(null);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError('');
    try {
      const res = await api.get<SlotGridData>(`/parking/${spaceId}/slot-grid`);
      setData(res.data);
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Failed to load slot grid');
    } finally {
      if (!silent) setLoading(false);
    }
  }, [spaceId]);

  useEffect(() => {
    load();
    // Auto-refresh every 30 seconds
    intervalRef.current = setInterval(() => load(true), 30_000);
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, [load]);

  // Close on Escape
  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [onClose]);

  const summary = data?.summary;
  const cols = data?.columns ?? 5;
  const gridCols = Math.min(Math.max(cols, 3), 10); // keep between 3 and 10

  return (
    /* Backdrop */
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-3 sm:p-6"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        className="relative w-full max-w-5xl max-h-[92vh] flex flex-col rounded-3xl bg-white dark:bg-gray-950 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* ── Header ── */}
        <div className="flex items-center justify-between px-5 py-4 bg-gradient-to-r from-teal-600 to-teal-800 flex-shrink-0">
          <div>
            <h2 className="text-lg font-extrabold text-white">{spaceTitle}</h2>
            <p className="text-teal-100 text-sm mt-0.5">Live Slot View</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              id="slot-grid-refresh-btn"
              onClick={() => load()}
              disabled={loading}
              className="p-2 rounded-xl bg-white/20 hover:bg-white/30 text-white transition-colors disabled:opacity-60"
              title="Refresh"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              id="slot-grid-close-btn"
              onClick={onClose}
              className="p-2 rounded-xl bg-white/20 hover:bg-white/30 text-white transition-colors"
              title="Close (Esc)"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* ── Summary Strip ── */}
        {summary && (
          <div className="flex items-center border-b border-gray-100 dark:border-gray-800 bg-gray-50 dark:bg-gray-900/60 flex-shrink-0">
            {([
              { label: 'Total', value: summary.total, color: 'text-gray-700 dark:text-gray-300', dot: 'bg-gray-400' },
              { label: 'Available', value: summary.available, color: 'text-emerald-700 dark:text-emerald-400', dot: 'bg-emerald-400' },
              { label: 'Occupied', value: summary.booked, color: 'text-red-600 dark:text-red-400', dot: 'bg-red-500' },
              { label: 'Reserved', value: summary.reserved, color: 'text-indigo-600 dark:text-indigo-400', dot: 'bg-indigo-500' },
            ] as const).map(({ label, value, color, dot }) => (
              <div key={label} className="flex-1 flex flex-col items-center py-2.5 border-r last:border-r-0 border-gray-200 dark:border-gray-800">
                <div className="flex items-center gap-1.5 mb-0.5">
                  <span className={`w-2 h-2 rounded-full ${dot}`} />
                  <span className="text-[10px] sm:text-xs text-gray-500 dark:text-gray-400">{label}</span>
                </div>
                <span className={`text-xl sm:text-2xl font-extrabold tabular-nums ${color}`}>{value}</span>
              </div>
            ))}
          </div>
        )}

        {/* ── Body ── */}
        <div className="flex-1 overflow-hidden flex flex-col lg:flex-row">
          {loading && !data ? (
            <div className="flex-1 flex flex-col items-center justify-center py-20 gap-3">
              <Loader2 className="h-8 w-8 animate-spin text-teal-600" />
              <p className="text-gray-500 dark:text-gray-400 text-sm">Loading slot grid…</p>
            </div>
          ) : error ? (
            <div className="flex-1 flex flex-col items-center justify-center py-20 gap-3">
              <AlertTriangle className="h-8 w-8 text-red-400" />
              <p className="text-red-600 dark:text-red-400 text-sm">{error}</p>
              <button onClick={() => load()} className="text-sm text-teal-600 dark:text-teal-400 underline">Try again</button>
            </div>
          ) : data ? (
            <>
              {/* Grid area */}
              <div className="flex-1 overflow-y-auto p-4 sm:p-6">
                {/* Legend */}
                <div className="flex flex-wrap items-center gap-2 sm:gap-3 mb-4">
                  {(Object.entries(STATUS_CONFIG) as [SlotStatus, typeof STATUS_CONFIG[SlotStatus]][]).map(([status, cfg]) => (
                    <div key={status} className="flex items-center gap-1.5">
                      <span className={`w-3 h-3 rounded-sm border ${cfg.border} ${cfg.bg}`} />
                      <span className="text-xs text-gray-600 dark:text-gray-400">{cfg.label}</span>
                    </div>
                  ))}
                  <span className="ml-auto text-xs text-gray-400 dark:text-gray-500 flex items-center gap-1">
                    <Clock className="h-3 w-3" /> 30s refresh
                  </span>
                </div>

                {/* Slot Grid */}
                <div
                  className="grid gap-2 sm:gap-2.5"
                  style={{ gridTemplateColumns: `repeat(${gridCols}, minmax(0, 1fr))` }}
                >
                  {data.slots.map((slot) => (
                    <SlotCell
                      key={slot.slotName}
                      slot={slot}
                      onClick={setSelectedSlot}
                      isSelected={selectedSlot?.slotName === slot.slotName}
                    />
                  ))}
                </div>
              </div>

              {/* Detail panel (right sidebar) */}
              <div className={`lg:w-72 lg:flex-shrink-0 border-t lg:border-t-0 lg:border-l border-gray-100 dark:border-gray-800 bg-gray-50/50 dark:bg-gray-900/30 overflow-y-auto transition-all duration-300 ${selectedSlot ? 'block' : 'hidden lg:flex lg:items-center'}`}>
                <div className="p-4 w-full">
                  {selectedSlot && selectedSlot.bookingInfo ? (
                    <SlotDetailPanel slot={selectedSlot} onClose={() => setSelectedSlot(null)} />
                  ) : (
                    <div className="flex flex-col items-center justify-center gap-3 text-center px-4 py-8">
                      <div className="w-14 h-14 rounded-2xl bg-gray-100 dark:bg-gray-800 flex items-center justify-center">
                        <Car className="h-7 w-7 text-gray-400" />
                      </div>
                      <div>
                        <p className="text-sm font-semibold text-gray-700 dark:text-gray-300">Select a slot</p>
                        <p className="text-xs text-gray-400 dark:text-gray-500 mt-1">
                          Click any occupied or reserved slot to view booking details
                        </p>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </>
          ) : null}
        </div>

        {/* ── Footer ── */}
        <div className="px-5 py-2.5 border-t border-gray-100 dark:border-gray-800 bg-gray-50 dark:bg-gray-900/60 flex items-center justify-between flex-shrink-0">
          <p className="text-xs text-gray-400 dark:text-gray-500">
            {data ? `${data.totalSpots} total slots · ${data.title}` : 'Loading…'}
          </p>
          {loading && data && <Loader2 className="h-3.5 w-3.5 animate-spin text-teal-600" />}
        </div>
      </div>
    </div>
  );
}
