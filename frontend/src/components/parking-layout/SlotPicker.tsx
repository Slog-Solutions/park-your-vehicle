// Buyer: pick a parking slot on the map (or let the system choose).
import { useEffect, useMemo, useState } from 'react';
import { Loader2, Shuffle, List, Map as MapIcon, CheckCircle2, Sparkles, AlertCircle } from 'lucide-react';
import SlotMap, { SlotLegend } from './SlotMap';
import type { Level, SlotVisualStatus, VehicleType } from './types';
import { isSlotElement } from './types';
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

const VEHICLE_META: Record<string, { label: string; icon: string }> = {
  twoWheeler: { label: '2-Wheeler', icon: '🛵' },
  fourWheeler: { label: '4-Wheeler', icon: '🚗' },
  heavyWheeler: { label: 'Heavy Vehicle', icon: '🚛' },
};

function normalizeType(type?: string): VehicleType {
  if (!type) return 'fourWheeler';
  const s = type.toLowerCase();
  if (s.includes('two') || s.includes('2w') || s.includes('bike') || s.includes('scooter') || s === 'twowheeler') return 'twoWheeler';
  if (s.includes('heavy') || s.includes('hv') || s.includes('truck') || s.includes('bus') || s === 'heavywheeler') return 'heavyWheeler';
  return 'fourWheeler';
}

export default function SlotPicker({ spaceId, vehicleType, start, end, value, onChange, refreshKey }: Props) {
  const [layout, setLayout] = useState<PublishedLayout | null>(null);
  const [avail, setAvail] = useState<Awaited<ReturnType<typeof layoutService.availability>>['slots'] | null>(null);
  const [error, setError] = useState('');
  const [view, setView] = useState<'map' | 'list'>('map');

  const normalizedPropType = normalizeType(vehicleType);
  const [selectedVehicleType, setSelectedVehicleType] = useState<VehicleType>(normalizedPropType);

  // Sync when prop vehicleType changes
  useEffect(() => {
    setSelectedVehicleType(normalizeType(vehicleType));
  }, [vehicleType]);

  useEffect(() => {
    layoutService.getPublished(spaceId).then(setLayout).catch(() => setError('Could not load the parking map'));
  }, [spaceId]);

  useEffect(() => {
    if (!layout || layout.slotMode !== 'manual') return;
    setAvail(null);
    layoutService
      .availability(spaceId, start.toISOString(), end.toISOString(), selectedVehicleType)
      .then((r) => {
        setAvail(r.slots);
        // Drop a selection that is no longer free
        if (value && !r.slots.some((s) => s.id === value && s.status === 'free')) onChange(null);
      })
      .catch(() => setError('Could not load free slots'));
  }, [layout, spaceId, selectedVehicleType, start.getTime(), end.getTime(), refreshKey]); // eslint-disable-line react-hooks/exhaustive-deps

  // Detect which vehicle types have slots in the published layout
  const availableTypesInLayout = useMemo(() => {
    if (!layout?.levels) return [];
    const set = new Set<VehicleType>();
    for (const lvl of layout.levels) {
      for (const el of lvl.elements) {
        if (isSlotElement(el) && el.slotGroup?.vehicleType) {
          set.add(el.slotGroup.vehicleType);
        }
      }
    }
    return Array.from(set);
  }, [layout]);

  const slotInfo = useMemo(() => {
    const m = new Map<string, { status: SlotVisualStatus }>();
    avail?.forEach((s) => m.set(s.key, { status: s.id === value ? 'selected' : s.status }));
    return m;
  }, [avail, value]);

  const levelBadges = useMemo(() => {
    const out: Record<string, number> = {};
    avail?.forEach((s) => {
      if (s.status === 'free' && s.vehicleType === selectedVehicleType) {
        out[s.levelId] = (out[s.levelId] || 0) + 1;
      }
    });
    return Object.fromEntries(Object.entries(out).map(([k, n]) => [k, `${n} free`]));
  }, [avail, selectedVehicleType]);

  if (!layout) return error ? <p className="text-sm text-red-600 py-2">{error}</p> : null;
  if (layout.slotMode === 'none') return null;
  if (layout.slotMode === 'auto') {
    return (
      <div className="flex items-center gap-3 p-3.5 rounded-2xl bg-teal-50 border border-teal-200/80 text-teal-800 text-sm">
        <Sparkles className="h-4 w-4 text-teal-600 flex-shrink-0" />
        <span>A parking slot will be automatically assigned to your vehicle when you book.</span>
      </div>
    );
  }

  // Free slots for currently selected vehicle type
  const free = avail?.filter((s) => s.status === 'free' && s.vehicleType === selectedVehicleType) || [];
  const selected = avail?.find((s) => s.id === value);
  const levels: Level[] = layout.levels;
  const currentMeta = VEHICLE_META[selectedVehicleType] || { label: 'Vehicle', icon: '🚗' };

  return (
    <div className="space-y-4 p-4 sm:p-5 rounded-2xl border border-slate-200 bg-white shadow-xs">
      {/* Header bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="text-sm sm:text-base font-bold text-slate-900">Choose Your Parking Slot</h3>
            {avail && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                {free.length} free
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Showing slots for <span className="font-semibold text-slate-700">{currentMeta.icon} {currentMeta.label}</span>
          </p>
        </div>

        {/* View mode toggle */}
        <div className="flex items-center gap-2">
          <div className="flex gap-1 p-1 rounded-xl bg-slate-100 border border-slate-200/60">
            <button
              type="button"
              onClick={() => setView('map')}
              aria-pressed={view === 'map'}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                view === 'map' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <MapIcon className="h-3.5 w-3.5" /> Map
            </button>
            <button
              type="button"
              onClick={() => setView('list')}
              aria-pressed={view === 'list'}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                view === 'list' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <List className="h-3.5 w-3.5" /> List
            </button>
          </div>
        </div>
      </div>

      {/* Vehicle Type Tabs (if the parking layout has multiple vehicle categories) */}
      {availableTypesInLayout.length > 1 && (
        <div className="flex items-center gap-2 overflow-x-auto pb-0.5">
          <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider flex-shrink-0">
            Layout for:
          </span>
          {availableTypesInLayout.map((vt) => {
            const meta = VEHICLE_META[vt] || { label: vt, icon: '🚗' };
            const isCurrent = vt === selectedVehicleType;
            return (
              <button
                key={vt}
                type="button"
                onClick={() => {
                  setSelectedVehicleType(vt);
                  // Drop selection if switching to another vehicle type
                  if (selected && selected.vehicleType !== vt) onChange(null);
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-bold transition-all ${
                  isCurrent
                    ? 'bg-slate-900 text-white shadow-xs'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200 border border-slate-200/60'
                }`}
              >
                <span>{meta.icon}</span>
                <span>{meta.label}</span>
                {vt === normalizedPropType && (
                  <span className={`text-[10px] px-1 py-0.2 rounded font-normal ${isCurrent ? 'bg-white/20 text-white' : 'bg-slate-200 text-slate-600'}`}>
                    Your Vehicle
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}

      {/* Main content: Map or List */}
      {!avail ? (
        <div className="flex flex-col items-center justify-center py-12 gap-2 text-slate-500">
          <Loader2 className="h-6 w-6 animate-spin text-teal-600" />
          <span className="text-xs font-medium">Checking live slot availability…</span>
        </div>
      ) : view === 'map' ? (
        <div className="space-y-3">
          <SlotMap
            levels={levels}
            slotInfo={slotInfo}
            levelBadges={levelBadges}
            height={360}
            vehicleType={selectedVehicleType}
            onSlotClick={(key) => {
              const s = avail.find((x) => x.key === key);
              if (s?.status === 'free') onChange(s.id === value ? null : s.id, s.label);
            }}
          />
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-100">
            <SlotLegend statuses={['free', 'selected', 'taken']} />
            <span className="text-[11px] text-slate-400">
              💡 Tap any green slot to select or change
            </span>
          </div>
        </div>
      ) : (
        <div className="max-h-72 overflow-y-auto space-y-3 pr-1">
          {[...new Set(free.map((s) => s.levelName))].map((lv) => (
            <div key={lv} className="bg-slate-50/80 rounded-xl p-3 border border-slate-200/80">
              <div className="flex items-center justify-between mb-2">
                <p className="text-xs font-bold text-slate-600 uppercase tracking-wider">{lv}</p>
                <span className="text-[11px] font-semibold text-slate-400">
                  {free.filter((s) => s.levelName === lv).length} slots available
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                {free
                  .filter((s) => s.levelName === lv)
                  .map((s) => {
                    const isSelected = s.id === value;
                    return (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => onChange(isSelected ? null : s.id, s.label)}
                        aria-pressed={isSelected}
                        className={`px-3 py-1.5 rounded-lg border text-xs font-bold transition-all shadow-2xs ${
                          isSelected
                            ? 'bg-teal-600 text-white border-teal-600 ring-2 ring-teal-200'
                            : 'bg-white border-slate-200 text-slate-700 hover:border-emerald-400 hover:text-emerald-700 hover:bg-emerald-50/50'
                        }`}
                      >
                        {s.label}
                      </button>
                    );
                  })}
              </div>
            </div>
          ))}
          {!free.length && (
            <div className="text-center py-8 px-4 rounded-xl bg-slate-50 border border-dashed border-slate-200">
              <AlertCircle className="h-6 w-6 text-slate-400 mx-auto mb-1.5" />
              <p className="text-xs font-bold text-slate-600">No free slots found for this time</p>
              <p className="text-[11px] text-slate-400 mt-0.5">Try choosing a different duration or time interval.</p>
            </div>
          )}
        </div>
      )}

      {/* Selected slot feedback banner */}
      <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          {selected ? (
            <div className="w-8 h-8 rounded-lg bg-teal-100 border border-teal-200 text-teal-700 flex items-center justify-center flex-shrink-0">
              <CheckCircle2 className="h-4 w-4" />
            </div>
          ) : (
            <div className="w-8 h-8 rounded-lg bg-slate-200/80 border border-slate-300/60 text-slate-600 flex items-center justify-center flex-shrink-0">
              <Sparkles className="h-4 w-4 text-amber-500" />
            </div>
          )}
          <div>
            {selected ? (
              <>
                <p className="text-[11px] font-semibold text-teal-700 uppercase tracking-wide">Reserved Slot</p>
                <p className="text-sm font-black text-slate-900">
                  {selected.levelName} • Slot {selected.label}
                </p>
              </>
            ) : (
              <>
                <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide">Auto-Assignment Active</p>
                <p className="text-xs font-semibold text-slate-700">
                  We'll automatically allocate the nearest available spot for your vehicle
                </p>
              </>
            )}
          </div>
        </div>

        {value ? (
          <button
            type="button"
            onClick={() => onChange(null)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-bold text-slate-700 hover:bg-slate-100 transition-colors shadow-2xs"
          >
            <Shuffle className="h-3.5 w-3.5 text-slate-500" /> Auto-assign instead
          </button>
        ) : (
          <span className="text-[11px] font-medium text-slate-400 hidden sm:inline">
            Tap any green slot to pick manually
          </span>
        )}
      </div>
    </div>
  );
}
