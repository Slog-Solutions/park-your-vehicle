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
  Calendar,
  Sparkles,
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
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function formatTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function formatDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString([], { day: 'numeric', month: 'short' });
}

// ─── Slot Configuration ───────────────────────────────────────────────────────

const STATUS_CONFIG = {
  available: {
    bg: 'bg-emerald-50 dark:bg-emerald-950/40',
    border: 'border-emerald-300 dark:border-emerald-700/70',
    text: 'text-emerald-700 dark:text-emerald-400',
    hover: 'hover:border-emerald-400 dark:hover:border-emerald-600',
    icon: CheckCircle2,
    label: 'Available',
    dot: 'bg-emerald-500',
    badge: 'bg-emerald-100 dark:bg-emerald-900/60 text-emerald-800 dark:text-emerald-300',
  },
  booked: {
    bg: 'bg-rose-50 dark:bg-rose-950/40',
    border: 'border-rose-300 dark:border-rose-700/70',
    text: 'text-rose-700 dark:text-rose-400',
    hover: 'hover:border-rose-500 dark:hover:border-rose-500 hover:shadow-md cursor-pointer',
    icon: Car,
    label: 'Booked / Occupied',
    dot: 'bg-rose-500',
    badge: 'bg-rose-100 dark:bg-rose-900/60 text-rose-800 dark:text-rose-300',
  },
  reserved: {
    bg: 'bg-violet-50 dark:bg-violet-950/40',
    border: 'border-violet-300 dark:border-violet-700/70',
    text: 'text-violet-700 dark:text-violet-400',
    hover: 'hover:border-violet-500 dark:hover:border-violet-500 hover:shadow-md cursor-pointer',
    icon: ShieldCheck,
    label: 'Reserved',
    dot: 'bg-violet-500',
    badge: 'bg-violet-100 dark:bg-violet-900/60 text-violet-800 dark:text-violet-300',
  },
  overdue: {
    bg: 'bg-amber-50 dark:bg-amber-950/40',
    border: 'border-amber-400 dark:border-amber-700/70',
    text: 'text-amber-700 dark:text-amber-400',
    hover: 'hover:border-amber-500 dark:hover:border-amber-500 hover:shadow-md cursor-pointer',
    icon: AlertTriangle,
    label: 'Overdue',
    dot: 'bg-amber-500',
    badge: 'bg-amber-100 dark:bg-amber-900/60 text-amber-800 dark:text-amber-300',
  },
} as const;

type SlotStatus = keyof typeof STATUS_CONFIG;

// ─── Slot Cell ────────────────────────────────────────────────────────────────

interface SlotCellProps {
  slot: Slot;
  onClick: (slot: Slot) => void;
  isSelected: boolean;
}

function SlotCell({ slot, onClick, isSelected }: SlotCellProps) {
  const status = (slot.status as SlotStatus) in STATUS_CONFIG ? (slot.status as SlotStatus) : 'available';
  const cfg = STATUS_CONFIG[status];
  const Icon = cfg.icon;
  const isInteractive = Boolean(slot.bookingInfo || slot.status !== 'available');

  return (
    <button
      type="button"
      id={`slot-cell-${slot.slotName}`}
      onClick={() => isInteractive && onClick(slot)}
      className={[
        'relative flex flex-col items-center justify-between rounded-xl border-2 transition-all duration-150 select-none text-left',
        'w-full min-h-[74px] p-2',
        cfg.bg,
        cfg.border,
        isSelected
          ? 'ring-2 ring-teal-500 ring-offset-2 dark:ring-offset-gray-900 shadow-md scale-[1.02] z-10'
          : 'shadow-xs',
        isInteractive ? cfg.hover : 'cursor-default opacity-90',
      ].join(' ')}
      title={`Slot ${slot.slotName} (${cfg.label})`}
    >
      <div className="w-full flex items-center justify-between">
        <span className={`text-xs font-black tracking-tight ${cfg.text}`}>
          {slot.slotName}
        </span>
        <span className={`w-2 h-2 rounded-full ${cfg.dot} ${status === 'available' ? 'animate-pulse' : ''}`} />
      </div>

      <div className="my-1 flex items-center justify-center">
        <Icon className={`h-5 w-5 ${cfg.text}`} />
      </div>

      <div className="w-full truncate text-center">
        {slot.bookingInfo?.vehicleNumber ? (
          <span className="font-mono text-[10px] font-bold text-gray-800 dark:text-gray-200 tracking-wider truncate block bg-white/60 dark:bg-black/30 rounded px-1 py-0.5">
            {slot.bookingInfo.vehicleNumber}
          </span>
        ) : (
          <span className="text-[10px] font-medium text-gray-500 dark:text-gray-400 capitalize">
            {status}
          </span>
        )}
      </div>
    </button>
  );
}

// ─── Info Row ─────────────────────────────────────────────────────────────────

function InfoRow({
  icon: Icon,
  label,
  value,
  mono,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: string;
  mono?: boolean;
}) {
  return (
    <div className="flex items-center gap-3">
      <div className="w-8 h-8 rounded-xl bg-gray-100 dark:bg-gray-800 flex items-center justify-center flex-shrink-0 text-gray-600 dark:text-gray-300">
        <Icon className="h-4 w-4" />
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-[11px] text-gray-400 uppercase tracking-wider font-semibold leading-none mb-1">{label}</p>
        <p className={`text-sm font-bold text-gray-900 dark:text-white truncate ${mono ? 'font-mono' : ''}`}>{value || '—'}</p>
      </div>
    </div>
  );
}

// ─── Main Inline Grid ─────────────────────────────────────────────────────────

export default function InlineSlotGrid({ spaceId, spaceTitle }: Props) {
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
      // If a slot was previously selected, keep it updated
      setSelectedSlot((prev) => {
        if (!prev) return null;
        const fresh = res.data.slots.find((s) => s.slotName === prev.slotName);
        return fresh ?? null;
      });
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Failed to load parking slots');
    } finally {
      if (!silent) setLoading(false);
    }
  }, [spaceId]);

  useEffect(() => {
    load();
    intervalRef.current = setInterval(() => load(true), 25_000);
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, [load]);

  const summary = data?.summary;
  const cols = data?.columns ?? 6;
  const gridCols = Math.min(Math.max(cols, 3), 10);

  return (
    <div className="p-4 sm:p-6 space-y-6">
      {/* ── Summary & Legend Strip ── */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-gray-100 dark:border-gray-800">
        {summary ? (
          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            {[
              { label: 'Total', count: summary.total, color: 'text-gray-900 dark:text-white', bg: 'bg-gray-100 dark:bg-gray-800' },
              { label: 'Available', count: summary.available, color: 'text-emerald-700 dark:text-emerald-400', bg: 'bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800' },
              { label: 'Occupied', count: summary.booked, color: 'text-rose-700 dark:text-rose-400', bg: 'bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800' },
              { label: 'Reserved', count: summary.reserved, color: 'text-violet-700 dark:text-violet-400', bg: 'bg-violet-50 dark:bg-violet-950/40 border border-violet-200 dark:border-violet-800' },
            ].map((item) => (
              <div key={item.label} className={`px-3 py-1.5 rounded-xl ${item.bg} flex items-center gap-2`}>
                <span className="text-xs font-semibold text-gray-500 dark:text-gray-400">{item.label}:</span>
                <span className={`text-base font-black tabular-nums ${item.color}`}>{item.count}</span>
              </div>
            ))}
          </div>
        ) : (
          <div className="h-8" />
        )}

        <div className="flex items-center gap-3">
          <span className="text-xs text-gray-400 dark:text-gray-500 hidden sm:flex items-center gap-1.5">
            <Clock className="h-3.5 w-3.5" /> Auto-sync 25s
          </span>
          <button
            type="button"
            onClick={() => load()}
            disabled={loading}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-xl bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-300 transition-colors disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      {/* ── Main Content: Grid + Inspector ── */}
      {loading && !data ? (
        <div className="flex flex-col items-center justify-center py-20 gap-3">
          <Loader2 className="h-8 w-8 animate-spin text-teal-600" />
          <p className="text-sm font-semibold text-gray-500 dark:text-gray-400">Loading slot grid layout...</p>
        </div>
      ) : error ? (
        <div className="flex flex-col items-center justify-center py-16 gap-3">
          <AlertTriangle className="h-8 w-8 text-rose-500" />
          <p className="text-sm font-semibold text-rose-600 dark:text-rose-400">{error}</p>
          <button
            type="button"
            onClick={() => load()}
            className="text-xs font-bold text-teal-600 hover:underline"
          >
            Retry Loading
          </button>
        </div>
      ) : data ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* ── Left / Center: Slots Grid ── */}
          <div className={`${selectedSlot ? 'lg:col-span-8 xl:col-span-8' : 'lg:col-span-12'} space-y-4`}>
            {/* Visual Header & Instruction */}
            <div className="flex items-center justify-between text-xs text-gray-500 dark:text-gray-400">
              <span className="font-semibold uppercase tracking-wider">
                Parking Bay &middot; {data.slots.length} Slots Configured
              </span>
              <span className="italic">
                Click any occupied / reserved slot to view vehicle & customer details
              </span>
            </div>

            {/* Dynamic Grid */}
            <div
              className="grid gap-2.5 sm:gap-3 p-4 bg-gray-50/70 dark:bg-gray-900/40 rounded-2xl border border-gray-200/80 dark:border-gray-800"
              style={{
                gridTemplateColumns: `repeat(${gridCols}, minmax(0, 1fr))`,
              }}
            >
              {data.slots.map((slot) => (
                <SlotCell
                  key={slot.slotName}
                  slot={slot}
                  onClick={(s) => setSelectedSlot((prev) => (prev?.slotName === s.slotName ? null : s))}
                  isSelected={selectedSlot?.slotName === slot.slotName}
                />
              ))}
            </div>

            {/* Quick Legend Footer */}
            <div className="flex flex-wrap items-center gap-4 text-xs pt-1">
              {(Object.entries(STATUS_CONFIG) as [SlotStatus, typeof STATUS_CONFIG[SlotStatus]][]).map(([key, cfg]) => (
                <div key={key} className="flex items-center gap-1.5">
                  <span className={`w-3 h-3 rounded-md border ${cfg.border} ${cfg.bg}`} />
                  <span className="text-gray-600 dark:text-gray-400 font-medium">{cfg.label}</span>
                </div>
              ))}
            </div>
          </div>

          {/* ── Right: Inspector Side Panel ── */}
          {selectedSlot && (
            <div className="lg:col-span-4 xl:col-span-4 sticky top-4">
              <div className="rounded-2xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 shadow-xl overflow-hidden">
                {/* Panel Header */}
                <div className="flex items-center justify-between px-5 py-3.5 bg-gradient-to-r from-teal-700 to-teal-800 text-white">
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded-md bg-white/20 font-black text-xs font-mono">
                      {selectedSlot.slotName}
                    </span>
                    <span className="font-bold text-sm">Slot Details</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedSlot(null)}
                    className="p-1 rounded-lg text-teal-200 hover:text-white hover:bg-white/10 transition-colors"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                {/* Panel Body */}
                <div className="p-5 space-y-4">
                  {selectedSlot.bookingInfo ? (
                    <>
                      <div className="flex items-center justify-between pb-3 border-b border-gray-100 dark:border-gray-800">
                        <span className="text-xs text-gray-500 dark:text-gray-400 font-semibold uppercase tracking-wider">
                          Status
                        </span>
                        <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold uppercase tracking-wider ${
                          (STATUS_CONFIG[selectedSlot.status as SlotStatus] || STATUS_CONFIG.booked).badge
                        }`}>
                          {selectedSlot.status}
                        </span>
                      </div>

                      <InfoRow
                        icon={User}
                        label="Customer Name"
                        value={selectedSlot.bookingInfo.customerName}
                      />

                      <InfoRow
                        icon={Phone}
                        label="Contact Phone"
                        value={selectedSlot.bookingInfo.contactNumber}
                      />

                      <InfoRow
                        icon={Hash}
                        label="Vehicle Number"
                        value={selectedSlot.bookingInfo.vehicleNumber}
                        mono
                      />

                      <InfoRow
                        icon={Car}
                        label="Vehicle Type & Model"
                        value={`${selectedSlot.bookingInfo.vehicleType || 'Vehicle'} ${
                          selectedSlot.bookingInfo.vehicleModel ? '· ' + selectedSlot.bookingInfo.vehicleModel : ''
                        }`}
                      />

                      {/* Timing Section */}
                      <div className="pt-2 border-t border-gray-100 dark:border-gray-800 grid grid-cols-2 gap-3">
                        <div className="p-2.5 rounded-xl bg-gray-50 dark:bg-gray-800/60 border border-gray-100 dark:border-gray-800">
                          <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider flex items-center gap-1 mb-1">
                            <Clock className="h-3 w-3" /> Check-In
                          </p>
                          <p className="text-xs font-extrabold text-gray-800 dark:text-gray-200">
                            {formatTime(selectedSlot.bookingInfo.startTime)}
                          </p>
                          <p className="text-[10px] text-gray-400">
                            {formatDate(selectedSlot.bookingInfo.startTime)}
                          </p>
                        </div>

                        <div className="p-2.5 rounded-xl bg-gray-50 dark:bg-gray-800/60 border border-gray-100 dark:border-gray-800">
                          <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider flex items-center gap-1 mb-1">
                            <Clock className="h-3 w-3" /> Check-Out
                          </p>
                          <p className="text-xs font-extrabold text-gray-800 dark:text-gray-200">
                            {formatTime(selectedSlot.bookingInfo.endTime)}
                          </p>
                          <p className="text-[10px] text-gray-400">
                            {formatDate(selectedSlot.bookingInfo.endTime)}
                          </p>
                        </div>
                      </div>

                      {/* Booking Tag */}
                      <div className="flex items-center justify-between text-xs pt-1 text-gray-400">
                        <span>Booking Type:</span>
                        <span className="font-semibold text-gray-700 dark:text-gray-300 capitalize">
                          {selectedSlot.bookingInfo.bookingType || 'Standard'}
                          {selectedSlot.bookingInfo.isPass ? ' (Pass)' : ''}
                        </span>
                      </div>
                    </>
                  ) : (
                    <div className="py-6 text-center text-gray-500 dark:text-gray-400 text-sm">
                      <p className="font-semibold">Slot {selectedSlot.slotName} is {selectedSlot.status}</p>
                      <p className="text-xs text-gray-400 mt-1">No active booking details associated with this slot.</p>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}
