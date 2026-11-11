// Seller / operator control panel: live slot map at any time of day, a
// per-slot timeline, blocking slots and moving bookings between slots.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'react-toastify';
import { ArrowRightLeft, Ban, CalendarClock, Clock, LayoutGrid, Loader2, Lock, MapPinned, RefreshCw, Unlock, X } from 'lucide-react';
import SlotMap, { SlotLegend } from './SlotMap';
import SpaceSelect, { useMySpaces } from './SpaceSelect';
import { STATUS_COLORS } from './Shapes';
import type { Level, SlotVisualStatus, VehicleType } from './types';
import { VEHICLE_COLORS } from './Shapes';
import { VEHICLE_LABEL } from './types';
import { errMsg, layoutService, type LiveSlot, type LiveStatus, type TimelineRow } from '../../services/layout.service';
import { Modal, btnDanger, btnPrimary, btnSecondary, inputCls } from '../dashboard/operators/Modal';

interface Props {
  canBlock: boolean;
  canMove: boolean;
  canDesign: boolean;
  onOpenDesigner?: () => void;
}

const pad = (n: number) => String(n).padStart(2, '0');
const toDateInput = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const toLocalInput = (d: Date) => `${toDateInput(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
const fmtTime = (s?: string | null) => (s ? new Date(s).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'open');
const fmtDT = (s?: string | null) => (s ? new Date(s).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : 'open-ended');

export default function SlotControlPanel({ canBlock, canMove, canDesign, onOpenDesigner }: Props) {
  const { spaces, spaceId, setSpaceId, error: spacesError } = useMySpaces('slotControl:space');
  const [levels, setLevels] = useState<Level[] | null>(null);
  const [tab, setTab] = useState<'live' | 'timeline'>('live');
  const [date, setDate] = useState(() => toDateInput(new Date()));
  const [minutes, setMinutes] = useState(() => { const d = new Date(); return d.getHours() * 60 + Math.floor(d.getMinutes() / 15) * 15; });
  const [followNow, setFollowNow] = useState(true);
  const [live, setLive] = useState<LiveStatus | null>(null);
  const [timeline, setTimeline] = useState<TimelineRow[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [moving, setMoving] = useState<LiveSlot | null>(null);
  const [blockOpen, setBlockOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [levelFilter, setLevelFilter] = useState<string | undefined>();
  const [typeFilter, setTypeFilter] = useState<VehicleType | null>(null);

  const at = useMemo(() => {
    if (followNow) return new Date();
    const [y, m, d] = date.split('-').map(Number);
    return new Date(y, m - 1, d, Math.floor(minutes / 60), minutes % 60);
  }, [date, minutes, followNow]);

  // Published layout for the chosen space
  useEffect(() => {
    if (!spaceId) return;
    setLevels(null);
    setLive(null);
    setTimeline(null);
    setSelectedId(null);
    layoutService.getPublished(spaceId).then((p) => setLevels(p.levels)).catch(() => setLevels([]));
  }, [spaceId]);

  const load = useCallback(async () => {
    if (!spaceId) return;
    setLoading(true);
    setError('');
    try {
      if (tab === 'live') setLive(await layoutService.live(spaceId, followNow ? undefined : at.toISOString()));
      else setTimeline((await layoutService.timeline(spaceId, new Date(date + 'T00:00:00').toISOString())).slots);
    } catch (e) {
      setError(errMsg(e, 'Could not load slots'));
    } finally {
      setLoading(false);
    }
  }, [spaceId, tab, at, followNow, date]);

  useEffect(() => { if (levels?.length) load(); }, [levels, load]);

  // Keep "now" fresh
  useEffect(() => {
    if (!followNow || tab !== 'live') return;
    const t = setInterval(load, 30000);
    return () => clearInterval(t);
  }, [followNow, tab, load]);

  const slotByKey = useMemo(() => new Map((live?.slots || []).map((s) => [s.key, s])), [live]);
  const selected = live?.slots.find((s) => s.id === selectedId) || null;

  const slotInfo = useMemo(() => {
    const m = new Map<string, { status: SlotVisualStatus; subLabel?: string }>();
    live?.slots.forEach((s) => {
      let status: SlotVisualStatus = s.status;
      if (moving) status = s.status === 'free' && s.vehicleType === moving.vehicleType ? 'free' : 'other';
      else if (typeFilter && s.vehicleType !== typeFilter) status = 'other';
      m.set(s.key, { status, subLabel: s.booking?.vehicleNumber || undefined });
    });
    return m;
  }, [live, moving, typeFilter]);

  const levelBadges = useMemo(() => {
    const out: Record<string, string> = {};
    live?.slots.forEach((s) => {
      const free = s.status === 'free' || s.status === 'arriving' ? 1 : 0;
      const prev = out[s.levelId] ? parseInt(out[s.levelId], 10) : 0;
      out[s.levelId] = `${prev + free} free`;
    });
    return out;
  }, [live]);

  const onSlotClick = async (key: string) => {
    const s = slotByKey.get(key);
    if (!s) return;
    if (moving) {
      if (s.status !== 'free' || s.vehicleType !== moving.vehicleType) { toast.info('Pick a free slot for the same vehicle type'); return; }
      setBusy(true);
      try {
        await layoutService.moveBooking(moving.booking!.bookingId, s.id);
        toast.success(`${moving.booking?.vehicleNumber || 'Booking'} moved ${moving.label} → ${s.label}`);
        setMoving(null);
        setSelectedId(s.id);
        await load();
      } catch (e) {
        toast.error(errMsg(e, 'Could not move the booking'));
      } finally {
        setBusy(false);
      }
      return;
    }
    setSelectedId(s.id);
  };

  const unblock = async (blockId: string) => {
    setBusy(true);
    try {
      await layoutService.unblock(spaceId, blockId);
      toast.success('Slot is available again');
      await load();
    } catch (e) { toast.error(errMsg(e)); } finally { setBusy(false); }
  };

  // ── Empty states ──
  if (!spaces) return <div className="flex justify-center py-20"><Loader2 className="h-6 w-6 animate-spin text-teal-600" /></div>;
  if (spacesError || !spaces.length) {
    return <p className="p-8 text-center text-gray-500">{spacesError || 'Add a parking space first.'}</p>;
  }

  const noLayout = levels && levels.length === 0;

  return (
    <div className="p-4 sm:p-6 max-w-7xl mx-auto space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="mr-auto">
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white flex items-center gap-2"><LayoutGrid className="h-6 w-6 text-teal-600" /> Slot control</h1>
          <p className="text-sm text-gray-500 dark:text-gray-400">See every slot at any time, block slots and move vehicles.</p>
        </div>
        <SpaceSelect spaces={spaces} value={spaceId} onChange={setSpaceId} />
        {canDesign && onOpenDesigner && (
          <button onClick={onOpenDesigner} className={btnSecondary}><MapPinned className="h-4 w-4" /> Edit layout</button>
        )}
      </div>

      {noLayout ? (
        <div className="text-center py-14 px-4 rounded-2xl border-2 border-dashed border-gray-300 dark:border-gray-700">
          <p className="text-lg font-bold text-gray-900 dark:text-white">This parking has no published layout yet</p>
          <p className="text-sm text-gray-500 mt-1 max-w-md mx-auto">Draw your lanes and slots in the layout designer and publish it. Then every booking gets a real slot you can manage here.</p>
          {canDesign && onOpenDesigner && <button onClick={onOpenDesigner} className={btnPrimary + ' mt-5'}><MapPinned className="h-4 w-4" /> Open layout designer</button>}
        </div>
      ) : (
        <>
          {/* Controls */}
          <div className="flex flex-wrap items-center gap-3 p-3 rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800">
            <div className="flex p-1 rounded-lg bg-gray-100 dark:bg-gray-800">
              {([['live', 'Live map', MapPinned], ['timeline', 'Timeline', CalendarClock]] as const).map(([id, label, Icon]) => (
                <button key={id} onClick={() => setTab(id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm font-semibold ${tab === id ? 'bg-white dark:bg-gray-700 text-teal-700 dark:text-teal-300 shadow-sm' : 'text-gray-600 dark:text-gray-400'}`}>
                  <Icon className="h-4 w-4" /> {label}
                </button>
              ))}
            </div>
            <input type="date" className={inputCls + ' !w-auto'} value={date} onChange={(e) => { setDate(e.target.value); setFollowNow(false); }} />
            {tab === 'live' && (
              <>
                <div className="flex items-center gap-2 flex-1 min-w-[220px]">
                  <Clock className="h-4 w-4 text-gray-400" />
                  <input type="range" min={0} max={1425} step={15} value={followNow ? new Date().getHours() * 60 + new Date().getMinutes() : minutes}
                    onChange={(e) => { setMinutes(Number(e.target.value)); setFollowNow(false); }}
                    className="flex-1 accent-teal-600" aria-label="Time of day" />
                  <span className="w-14 text-sm font-bold tabular-nums text-gray-900 dark:text-white">{at.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                </div>
                <button onClick={() => { setFollowNow(true); setDate(toDateInput(new Date())); }}
                  className={`px-3 py-1.5 rounded-lg text-sm font-semibold border ${followNow ? 'bg-teal-600 text-white border-teal-600' : 'border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-200'}`}>
                  Now
                </button>
              </>
            )}
            <button onClick={load} className={btnSecondary + ' !py-1.5'} aria-label="Refresh"><RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} /></button>
          </div>

          {error && <div className="p-3 rounded-lg bg-red-50 text-red-700 text-sm">{error}</div>}

          {tab === 'live' && live && levels && (
            <>
              {/* Summary */}
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                {([
                  ['Total', live.summary.total, '#0f172a'],
                  ['Free', live.summary.free, STATUS_COLORS.free.stroke],
                  ['Parked / booked', live.summary.occupied, STATUS_COLORS.occupied.stroke],
                  ['Arriving soon', live.summary.arriving, STATUS_COLORS.arriving.stroke],
                  ['Overdue', live.summary.overdue, STATUS_COLORS.overdue.stroke],
                  ['Blocked', live.summary.blocked, STATUS_COLORS.blocked.stroke],
                ] as const).map(([label, n, color]) => (
                  <div key={label} className="p-3 rounded-xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800">
                    <p className="text-xs font-semibold text-gray-500">{label}</p>
                    <p className="text-2xl font-extrabold tabular-nums" style={{ color }}>{n}</p>
                  </div>
                ))}
              </div>
              {/* Vehicle types: free / total, tap to show only that type */}
              <div className="flex flex-wrap gap-2">
                {(['twoWheeler', 'fourWheeler', 'heavyWheeler'] as VehicleType[]).map((t) => {
                  const all = live.slots.filter((s) => s.vehicleType === t);
                  if (!all.length) return null;
                  const free = all.filter((s) => s.status === 'free' || s.status === 'arriving').length;
                  const active = typeFilter === t;
                  return (
                    <button key={t} onClick={() => setTypeFilter(active ? null : t)} aria-pressed={active}
                      className={`inline-flex items-center gap-2 px-3 py-2 rounded-xl border-2 text-sm font-semibold ${active ? 'border-gray-900 dark:border-white' : 'border-gray-200 dark:border-gray-700'} bg-white dark:bg-gray-900`}>
                      <span className="h-4 w-4 rounded" style={{ background: VEHICLE_COLORS[t].fill, border: `2px solid ${VEHICLE_COLORS[t].stroke}` }} />
                      {VEHICLE_LABEL[t]}
                      <span className="tabular-nums"><b className="text-green-700 dark:text-green-400">{free}</b><span className="text-gray-500"> free / {all.length}</span></span>
                    </button>
                  );
                })}
                {typeFilter && <button onClick={() => setTypeFilter(null)} className="px-3 py-2 text-sm font-semibold text-teal-700 dark:text-teal-300">Show all</button>}
              </div>

              {live.unassignedBookings > 0 && (
                <p className="text-sm p-3 rounded-lg bg-amber-50 dark:bg-amber-900/20 text-amber-800 dark:text-amber-300">
                  {live.unassignedBookings} booking(s) at this time were made before the layout was published and have no slot yet.
                </p>
              )}

              {moving && (
                <div className="flex items-center justify-between gap-3 p-3 rounded-xl bg-teal-600 text-white">
                  <span className="text-sm font-semibold"><ArrowRightLeft className="inline h-4 w-4 mr-1" /> Tap a green slot to move {moving.booking?.vehicleNumber || 'this booking'} from {moving.label}</span>
                  <button onClick={() => setMoving(null)} className="px-3 py-1 rounded-lg bg-white/20 text-sm font-bold">Cancel</button>
                </div>
              )}

              <div className="grid lg:grid-cols-[1fr_340px] gap-5">
                <div className="space-y-3">
                  <SlotMap levels={levels} slotInfo={slotInfo} onSlotClick={busy ? undefined : onSlotClick} levelBadges={levelBadges} height={520}
                    activeLevelId={levelFilter} onLevelChange={setLevelFilter} />
                  <SlotLegend statuses={['free', 'arriving', 'booked', 'occupied', 'overdue', 'blocked']} />
                </div>

                {/* Slot details */}
                <aside className="rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 p-4 h-fit lg:sticky lg:top-4">
                  {!selected ? (
                    <p className="text-sm text-gray-500 text-center py-8">Tap a slot on the map to see who is there and what you can do.</p>
                  ) : (
                    <SlotDetails
                      slot={selected}
                      canBlock={canBlock}
                      canMove={canMove}
                      busy={busy}
                      onClose={() => setSelectedId(null)}
                      onMove={() => { setMoving(selected); toast.info('Now tap a free slot on the map'); }}
                      onBlock={() => setBlockOpen(true)}
                      onUnblock={() => selected.block && unblock(selected.block.id)}
                    />
                  )}
                </aside>
              </div>
            </>
          )}

          {tab === 'timeline' && timeline && (
            <Timeline rows={timeline} date={date} onPick={(slotId) => { setTab('live'); setSelectedId(slotId); }} />
          )}

          {loading && !live && !timeline && <div className="flex justify-center py-16"><Loader2 className="h-6 w-6 animate-spin text-teal-600" /></div>}
        </>
      )}

      {selected && (
        <BlockModal
          open={blockOpen}
          onClose={() => setBlockOpen(false)}
          slot={selected}
          from={at}
          onSubmit={async (start, end, reason) => {
            setBusy(true);
            try {
              await layoutService.block(spaceId, selected.id, { start, end, reason });
              toast.success(`Slot ${selected.label} blocked`);
              setBlockOpen(false);
              await load();
            } catch (e) { toast.error(errMsg(e, 'Could not block the slot')); } finally { setBusy(false); }
          }}
          busy={busy}
        />
      )}
    </div>
  );
}

function SlotDetails({ slot, canBlock, canMove, busy, onClose, onMove, onBlock, onUnblock }: {
  slot: LiveSlot; canBlock: boolean; canMove: boolean; busy: boolean;
  onClose: () => void; onMove: () => void; onBlock: () => void; onUnblock: () => void;
}) {
  const c = STATUS_COLORS[slot.status === 'free' ? 'free' : slot.status];
  const b = slot.booking;
  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between">
        <div>
          <p className="text-2xl font-extrabold text-gray-900 dark:text-white">{slot.label}</p>
          <p className="text-sm text-gray-500">Level {slot.levelName} · {VEHICLE_LABEL[slot.vehicleType]}{slot.tags?.length ? ` · ${slot.tags.join(', ')}` : ''}</p>
        </div>
        <button onClick={onClose} aria-label="Close" className="p-1 text-gray-400 hover:text-gray-700"><X className="h-5 w-5" /></button>
      </div>
      <span className="inline-block px-3 py-1 rounded-full text-sm font-bold" style={{ background: c.fill, color: c.text, border: `1px solid ${c.stroke}` }}>{c.label}</span>

      {b && (
        <div className="p-3 rounded-xl bg-gray-50 dark:bg-gray-800 text-sm space-y-1">
          <p className="text-lg font-bold text-gray-900 dark:text-white">{b.vehicleNumber || 'Vehicle'}</p>
          {b.customerName && <p className="text-gray-700 dark:text-gray-200">{b.customerName}{b.contactNumber ? ` · ${b.contactNumber}` : ''}</p>}
          <p className="text-gray-600 dark:text-gray-300">{fmtDT(b.startTime)} → {fmtDT(b.endTime)}</p>
          <p className="text-gray-500 capitalize">{b.bookingType === 'walkin' ? 'Walk-in' : 'Online'} · {b.status} · payment {b.paymentStatus}</p>
        </div>
      )}
      {slot.block && (
        <div className="p-3 rounded-xl bg-gray-100 dark:bg-gray-800 text-sm">
          <p className="font-bold text-gray-900 dark:text-white">Blocked</p>
          <p className="text-gray-600 dark:text-gray-300">{fmtDT(slot.block.start)} → {fmtDT(slot.block.end)}</p>
          {slot.block.reason && <p className="text-gray-500">{slot.block.reason}</p>}
        </div>
      )}

      <div className="flex flex-col gap-2">
        {b && canMove && (
          <button className={btnPrimary} onClick={onMove} disabled={busy}><ArrowRightLeft className="h-4 w-4" /> Move to another slot</button>
        )}
        {!slot.block && canBlock && (
          <button className={btnSecondary} onClick={onBlock} disabled={busy}><Lock className="h-4 w-4" /> Block this slot</button>
        )}
        {slot.block && canBlock && (
          <button className={btnSecondary} onClick={onUnblock} disabled={busy}><Unlock className="h-4 w-4" /> Unblock</button>
        )}
        {!canBlock && !canMove && <p className="text-xs text-gray-500">You can view slots. Ask your seller for permission to block slots or move bookings.</p>}
      </div>
    </div>
  );
}

function BlockModal({ open, onClose, slot, from, onSubmit, busy }: {
  open: boolean; onClose: () => void; slot: LiveSlot; from: Date; busy: boolean;
  onSubmit: (start: string, end: string, reason: string) => void;
}) {
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [reason, setReason] = useState('');
  useEffect(() => {
    if (!open) return;
    const s = new Date(Math.max(Date.now(), from.getTime()));
    setStart(toLocalInput(s));
    setEnd(toLocalInput(new Date(s.getTime() + 2 * 60 * 60 * 1000)));
    setReason('');
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const valid = start && end && new Date(end) > new Date(start);
  const quick = (h: number) => setEnd(toLocalInput(new Date(new Date(start).getTime() + h * 3600 * 1000)));
  return (
    <Modal open={open} onClose={onClose} title={`Block slot ${slot.label}`} subtitle="No booking will be given this slot during the block."
      footer={<>
        <button className={btnSecondary} onClick={onClose} disabled={busy}>Cancel</button>
        <button className={btnDanger} disabled={!valid || busy} onClick={() => onSubmit(new Date(start).toISOString(), new Date(end).toISOString(), reason)}>
          {busy && <Loader2 className="h-4 w-4 animate-spin" />}<Ban className="h-4 w-4" /> Block slot
        </button>
      </>}>
      <div className="space-y-3">
        <div className="grid sm:grid-cols-2 gap-3">
          <label className="text-sm font-semibold text-gray-700 dark:text-gray-200">From<input type="datetime-local" className={inputCls + ' mt-1'} value={start} onChange={(e) => setStart(e.target.value)} /></label>
          <label className="text-sm font-semibold text-gray-700 dark:text-gray-200">Until<input type="datetime-local" className={inputCls + ' mt-1'} value={end} onChange={(e) => setEnd(e.target.value)} /></label>
        </div>
        <div className="flex flex-wrap gap-2">
          {[1, 2, 4, 8, 24].map((h) => (
            <button key={h} onClick={() => quick(h)} className="px-3 py-1 rounded-full border border-gray-300 dark:border-gray-600 text-xs font-semibold">{h < 24 ? `${h} hr` : '1 day'}</button>
          ))}
        </div>
        <input className={inputCls} placeholder="Reason (e.g. maintenance, VIP)" value={reason} maxLength={200} onChange={(e) => setReason(e.target.value)} />
      </div>
    </Modal>
  );
}

function Timeline({ rows, date, onPick }: { rows: TimelineRow[]; date: string; onPick: (slotId: string) => void }) {
  const dayStart = new Date(date + 'T00:00:00').getTime();
  const DAY = 24 * 3600 * 1000;
  const pct = (t: string) => Math.min(100, Math.max(0, ((new Date(t).getTime() - dayStart) / DAY) * 100));
  const now = Date.now();
  const showNow = now >= dayStart && now < dayStart + DAY;
  const levels = [...new Set(rows.map((r) => r.levelName))];
  const barColor = (status: string) =>
    status === 'overdue' ? STATUS_COLORS.overdue : status === 'active' ? STATUS_COLORS.occupied : STATUS_COLORS.booked;

  return (
    <div className="rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 overflow-x-auto">
      <div className="min-w-[900px]">
        <div className="flex sticky top-0 bg-white dark:bg-gray-900 border-b border-gray-200 dark:border-gray-800 z-10">
          <div className="w-28 flex-shrink-0 px-3 py-2 text-xs font-bold text-gray-500">Slot</div>
          <div className="flex-1 relative h-8">
            {Array.from({ length: 24 }, (_, h) => (
              <span key={h} className="absolute top-2 text-[10px] text-gray-400" style={{ left: `${(h / 24) * 100}%` }}>{pad(h)}</span>
            ))}
          </div>
        </div>
        {levels.map((lv) => (
          <div key={lv}>
            {levels.length > 1 && <div className="px-3 py-1.5 text-xs font-bold bg-gray-50 dark:bg-gray-800 text-gray-600 dark:text-gray-300">Level {lv}</div>}
            {rows.filter((r) => r.levelName === lv).map((r) => (
              <div key={r.id} className="flex border-b border-gray-100 dark:border-gray-800 hover:bg-gray-50 dark:hover:bg-gray-800/50">
                <button onClick={() => onPick(r.id)} className="w-28 flex-shrink-0 px-3 py-2 text-left text-sm font-bold text-gray-800 dark:text-gray-100 hover:text-teal-700">{r.label}</button>
                <div className="flex-1 relative h-10">
                  {Array.from({ length: 24 }, (_, h) => (
                    <span key={h} className="absolute top-0 bottom-0 border-l border-gray-100 dark:border-gray-800" style={{ left: `${(h / 24) * 100}%` }} />
                  ))}
                  {r.blocks.map((b) => (
                    <span key={b.id} title={`Blocked ${fmtTime(b.start)}–${fmtTime(b.end)}${b.reason ? ` · ${b.reason}` : ''}`}
                      className="absolute top-1.5 bottom-1.5 rounded-md"
                      style={{ left: `${pct(b.start)}%`, width: `${Math.max(0.6, pct(b.end) - pct(b.start))}%`, background: 'repeating-linear-gradient(45deg,#d1d5db 0 6px,#e5e7eb 6px 12px)' }} />
                  ))}
                  {r.bookings.map((b) => {
                    const c = barColor(b.status);
                    return (
                      <button key={b.bookingId} onClick={() => onPick(r.id)}
                        title={`${b.vehicleNumber || ''} ${fmtTime(b.start)}–${fmtTime(b.end)} (${b.status})`}
                        className="absolute top-1.5 bottom-1.5 rounded-md px-1.5 text-[11px] font-bold truncate text-left"
                        style={{ left: `${pct(b.start)}%`, width: `${Math.max(0.8, pct(b.end) - pct(b.start))}%`, background: c.fill, color: c.text, border: `1px solid ${c.stroke}` }}>
                        {b.vehicleNumber}
                      </button>
                    );
                  })}
                  {showNow && <span className="absolute top-0 bottom-0 w-0.5 bg-red-500" style={{ left: `${((now - dayStart) / DAY) * 100}%` }} />}
                </div>
              </div>
            ))}
          </div>
        ))}
        {!rows.length && <p className="p-8 text-center text-sm text-gray-500">No slots.</p>}
      </div>
    </div>
  );
}
