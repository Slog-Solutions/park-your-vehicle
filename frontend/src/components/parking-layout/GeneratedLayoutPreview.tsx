// Buyer: fallback slot layout for lots whose seller has NOT published a designed
// layout. The grid is generated from the lot's registered capacity per vehicle
// type (car / bike / heavy). It is a preview only — the slot itself is assigned
// automatically at entry, so nothing here is selectable.
import { useMemo, useState } from 'react';
import { Info } from 'lucide-react';

type VType = 'twoWheeler' | 'fourWheeler' | 'heavyWheeler';

interface Props {
  vehicleSpots?: Partial<Record<VType, number>>;
  availableVehicleSpots?: Partial<Record<VType, number>>;
  /** the buyer's vehicle type — opened by default */
  vehicleType: string;
}

const META: Record<VType, { label: string; icon: string; prefix: string; cols: number; w: number; h: number }> = {
  twoWheeler: { label: 'Bike', icon: '🛵', prefix: 'B', cols: 8, w: 30, h: 46 },
  fourWheeler: { label: 'Car', icon: '🚗', prefix: 'C', cols: 6, w: 44, h: 64 },
  heavyWheeler: { label: 'Heavy', icon: '🚛', prefix: 'H', cols: 4, w: 64, h: 104 },
};
const ORDER: VType[] = ['fourWheeler', 'twoWheeler', 'heavyWheeler'];
const MAX_SHOWN = 120;

export default function GeneratedLayoutPreview({ vehicleSpots, availableVehicleSpots, vehicleType }: Props) {
  const types = useMemo(() => ORDER.filter((t) => (vehicleSpots?.[t] ?? 0) > 0), [vehicleSpots]);
  const [picked, setPicked] = useState<VType | null>(null);

  if (!types.length) return null;
  const active: VType = picked && types.includes(picked) ? picked : types.includes(vehicleType as VType) ? (vehicleType as VType) : types[0];
  const m = META[active];
  const total = vehicleSpots?.[active] ?? 0;
  const freeRaw = availableVehicleSpots?.[active];
  const free = typeof freeRaw === 'number' ? Math.max(0, Math.min(total, freeRaw)) : total;
  const shown = Math.min(total, MAX_SHOWN);
  // Slots are drawn in aisle-facing pairs: [slot][slot] | lane | [slot][slot]
  const slots = Array.from({ length: shown }, (_, i) => ({
    label: `${m.prefix}-${String(i + 1).padStart(2, '0')}`,
    // first (total - free) slots shown as taken
    taken: i < total - free,
  }));

  return (
    <div className="space-y-3 p-4 rounded-2xl border border-slate-200 bg-white">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold text-slate-900">Parking Layout</h3>
          <p className="text-xs text-slate-500">{free} of {total} {m.label.toLowerCase()} slots free</p>
        </div>
        <div className="flex gap-1 p-1 rounded-xl bg-slate-100 border border-slate-200/60">
          {types.map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setPicked(t)}
              aria-pressed={t === active}
              className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                t === active ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <span>{META[t].icon}</span>
              {META[t].label}
            </button>
          ))}
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3 overflow-x-auto">
        <div className="flex items-center justify-between text-[11px] font-bold mb-2">
          <span className="px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-700">ENTRY ↓</span>
          <span className="px-2 py-0.5 rounded-md bg-rose-100 text-rose-700">EXIT ↑</span>
        </div>
        <div
          className="mx-auto grid gap-1.5 w-max"
          style={{ gridTemplateColumns: `repeat(${m.cols}, ${m.w}px)` }}
        >
          {slots.map((s) => (
            <div
              key={s.label}
              title={`${s.label} · ${s.taken ? 'Occupied' : 'Free'}`}
              className={`flex flex-col items-center justify-center rounded-md border text-[9px] font-bold ${
                s.taken
                  ? 'bg-slate-200 border-slate-300 text-slate-400'
                  : 'bg-emerald-50 border-emerald-400 text-emerald-700'
              }`}
              style={{ width: m.w, height: m.h }}
            >
              <span className="text-[13px] leading-none">{s.taken ? m.icon : ''}</span>
              {s.label}
            </div>
          ))}
        </div>
        {total > shown && (
          <p className="mt-2 text-center text-[11px] text-slate-400">+{total - shown} more slots not shown</p>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-3 text-xs font-semibold text-slate-600">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-3.5 w-3.5 rounded-md border border-emerald-400 bg-emerald-50" /> Free
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-3.5 w-3.5 rounded-md border border-slate-300 bg-slate-200" /> Occupied
        </span>
      </div>

      <div className="flex items-start gap-2 text-[11px] text-slate-500">
        <Info className="h-3.5 w-3.5 mt-0.5 flex-shrink-0" />
        <span>This lot has no fixed slot map, so a free slot is assigned to you automatically on arrival.</span>
      </div>
    </div>
  );
}
