// Buyer: pick a parking slot on the map (or let the system choose).
import { useEffect, useMemo, useState } from 'react';
import { Loader2, MapPin, Shuffle, List, Map as MapIcon } from 'lucide-react';
import SlotMap, { SlotLegend } from './SlotMap';
import type { Level, SlotVisualStatus } from './types';
import { layoutService, type PublishedLayout } from '../../services/layout.service';

interface Props {
  spaceId: string;
  vehicleType: string;
  start: Date;
  end: Date;
  value: string | null; // selected slot id (null = any)
  onChange: (slotId: string | null, label?: string) => void;
  /** bump to force a refresh (e.g. after a "slot taken" error) */
  refreshKey?: number;
}

export default function SlotPicker({ spaceId, vehicleType, start, end, value, onChange, refreshKey }: Props) {
  const [layout, setLayout] = useState<PublishedLayout | null>(null);
  const [avail, setAvail] = useState<Awaited<ReturnType<typeof layoutService.availability>>['slots'] | null>(null);
  const [error, setError] = useState('');
  const [view, setView] = useState<'map' | 'list'>('map');

  useEffect(() => {
    layoutService.getPublished(spaceId).then(setLayout).catch(() => setError('Could not load the parking map'));
  }, [spaceId]);

  useEffect(() => {
    if (!layout || layout.slotMode !== 'manual') return;
    setAvail(null);
    layoutService
      .availability(spaceId, start.toISOString(), end.toISOString(), vehicleType)
      .then((r) => {
        setAvail(r.slots);
        // Drop a selection that is no longer free
        if (value && !r.slots.some((s) => s.id === value && s.status === 'free')) onChange(null);
      })
      .catch(() => setError('Could not load free slots'));
  }, [layout, spaceId, vehicleType, start.getTime(), end.getTime(), refreshKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const slotInfo = useMemo(() => {
    const m = new Map<string, { status: SlotVisualStatus }>();
    avail?.forEach((s) => m.set(s.key, { status: s.id === value ? 'selected' : s.status }));
    return m;
  }, [avail, value]);

  const levelBadges = useMemo(() => {
    const out: Record<string, number> = {};
    avail?.forEach((s) => { if (s.status === 'free') out[s.levelId] = (out[s.levelId] || 0) + 1; });
    return Object.fromEntries(Object.entries(out).map(([k, n]) => [k, `${n} free`]));
  }, [avail]);

  if (!layout) return error ? <p className="text-sm text-red-600">{error}</p> : null;
  if (layout.slotMode === 'none') return null;
  if (layout.slotMode === 'auto') {
    return (
      <p className="flex items-center gap-2 p-3 rounded-xl bg-teal-50 dark:bg-teal-900/20 text-sm text-teal-800 dark:text-teal-200">
        <MapPin className="h-4 w-4" /> A parking slot will be assigned to you automatically.
      </p>
    );
  }

  const free = avail?.filter((s) => s.status === 'free') || [];
  const selected = avail?.find((s) => s.id === value);
  const levels: Level[] = layout.levels;

  return (
    <div className="space-y-3 p-4 rounded-2xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="font-bold text-gray-900 dark:text-white">Choose your parking slot</p>
          <p className="text-xs text-gray-500">{avail ? `${free.length} free for your time` : 'Checking free slots…'}</p>
        </div>
        <div className="flex gap-1 p-1 rounded-lg bg-gray-100 dark:bg-gray-800">
          <button onClick={() => setView('map')} aria-pressed={view === 'map'} className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold ${view === 'map' ? 'bg-white dark:bg-gray-700 shadow-sm' : ''}`}><MapIcon className="h-3.5 w-3.5" /> Map</button>
          <button onClick={() => setView('list')} aria-pressed={view === 'list'} className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold ${view === 'list' ? 'bg-white dark:bg-gray-700 shadow-sm' : ''}`}><List className="h-3.5 w-3.5" /> List</button>
        </div>
      </div>

      {!avail ? (
        <div className="flex justify-center py-8"><Loader2 className="h-5 w-5 animate-spin text-teal-600" /></div>
      ) : view === 'map' ? (
        <>
          <SlotMap
            levels={levels}
            slotInfo={slotInfo}
            levelBadges={levelBadges}
            height={340}
            onSlotClick={(key) => {
              const s = avail.find((x) => x.key === key);
              if (s?.status === 'free') onChange(s.id === value ? null : s.id, s.label);
            }}
          />
          <SlotLegend statuses={['free', 'selected', 'taken']} />
        </>
      ) : (
        <div className="max-h-64 overflow-y-auto space-y-3">
          {[...new Set(free.map((s) => s.levelName))].map((lv) => (
            <div key={lv}>
              <p className="text-xs font-bold text-gray-500 mb-1">Level {lv}</p>
              <div className="flex flex-wrap gap-1.5">
                {free.filter((s) => s.levelName === lv).map((s) => (
                  <button key={s.id} onClick={() => onChange(s.id === value ? null : s.id, s.label)} aria-pressed={s.id === value}
                    className={`px-3 py-1.5 rounded-lg border text-sm font-bold ${s.id === value ? 'bg-teal-600 text-white border-teal-600' : 'border-green-300 text-green-800 dark:text-green-300 hover:bg-green-50'}`}>
                    {s.label}
                  </button>
                ))}
              </div>
            </div>
          ))}
          {!free.length && <p className="text-sm text-gray-500">No slots are free for this time.</p>}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <p className="text-sm text-gray-700 dark:text-gray-200">
          {selected ? <>Your slot: <b>{selected.levelName} · {selected.label}</b></> : 'No slot chosen — we will pick the nearest free one.'}
        </p>
        {value && (
          <button onClick={() => onChange(null)} className="inline-flex items-center gap-1 text-sm font-semibold text-teal-700 dark:text-teal-300">
            <Shuffle className="h-4 w-4" /> Any free slot
          </button>
        )}
      </div>
    </div>
  );
}
