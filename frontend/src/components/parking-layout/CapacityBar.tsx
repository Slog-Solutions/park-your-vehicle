// Per-vehicle-type slot counts: designed in the layout vs registered for the
// parking. Doubles as the colour legend, a "show only this type" filter, and
// a per-type "I'm done with this one" save checkpoint (finish 2-wheeler,
// save it, move to 4-wheeler, save it, etc. — one type at a time).
import { AlertTriangle, Check, CheckCircle2, Loader2, Save } from 'lucide-react';
import type { VehicleType } from './types';
import { VEHICLE_LABEL } from './types';
import { VEHICLE_COLORS } from './Shapes';

export type Counts = Record<VehicleType, number>;
export interface RegisteredCapacity extends Counts { total: number; perType: boolean }

const TYPES: VehicleType[] = ['twoWheeler', 'fourWheeler', 'heavyWheeler'];

export const sumCounts = (c: Counts) => c.twoWheeler + c.fourWheeler + c.heavyWheeler;

/** Same rule as the backend's compareCapacity(). */
export function capacityMismatches(registered: RegisteredCapacity | null, designed: Counts) {
  if (!registered) return [];
  if (registered.perType) {
    return TYPES.filter((t) => registered[t] !== designed[t]).map((t) => ({ vehicleType: t as VehicleType | 'all', registered: registered[t], designed: designed[t] }));
  }
  const total = sumCounts(designed);
  return registered.total !== total ? [{ vehicleType: 'all' as const, registered: registered.total, designed: total }] : [];
}

export const mismatchText = (m: { vehicleType: string; registered: number; designed: number }) => {
  const name = m.vehicleType === 'all' ? 'Total' : VEHICLE_LABEL[m.vehicleType as VehicleType];
  const diff = m.designed - m.registered;
  return `${name}: registered ${m.registered}, layout has ${m.designed} (${diff > 0 ? `${diff} too many` : `${-diff} missing`})`;
};

interface Props {
  registered: RegisteredCapacity | null;
  designed: Counts;
  filter: VehicleType | null;
  onFilter: (t: VehicleType | null) => void;
  /** Last count explicitly saved per type (undefined = not confirmed yet this session). */
  savedCounts?: Partial<Record<VehicleType, number>>;
  /** Provide to show a Save button per type; omit to hide the feature entirely. */
  onSaveType?: (t: VehicleType) => void;
  savingType?: VehicleType | null;
}

export default function CapacityBar({ registered, designed, filter, onFilter, savedCounts, onSaveType, savingType }: Props) {
  const mismatches = capacityMismatches(registered, designed);
  const designedTotal = sumCounts(designed);

  return (
    <div className="flex flex-wrap items-center gap-2 px-3 py-2 border-b border-gray-200 dark:border-gray-800 bg-gray-50 dark:bg-gray-900">
      <span className="text-xs font-bold text-gray-500 mr-1">Slots</span>
      {TYPES.map((t) => {
        const reg = registered?.perType ? registered[t] : null;
        const d = designed[t];
        const state = reg === null ? 'none' : d === reg ? 'ok' : d > reg ? 'over' : 'under';
        const c = VEHICLE_COLORS[t];
        const active = filter === t;
        const isSavedNow = d > 0 && savedCounts?.[t] === d;
        const isSaving = savingType === t;
        return (
          <div
            key={t}
            className={`inline-flex items-center gap-1.5 pl-2 pr-1.5 py-1 rounded-lg border-2 text-sm font-semibold transition-all ${
              active
                ? 'ring-2 ring-offset-1 scale-[1.02] shadow-sm'
                : 'opacity-80 hover:opacity-100'
            } ${state === 'over' || state === 'under' ? 'border-red-400 bg-red-50 dark:bg-red-900/20' : active ? 'bg-white dark:bg-gray-800' : 'border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800'}`}
            style={active ? { borderColor: c.stroke, ringColor: c.stroke, ['--tw-ring-color' as any]: c.stroke, background: c.fill + '44' } : undefined}
          >
            <button
              type="button"
              onClick={() => onFilter(active ? null : t)}
              aria-pressed={active}
              title={active ? 'Show all vehicle types' : `Highlight only ${VEHICLE_LABEL[t]} slots`}
              className="inline-flex items-center gap-2 py-0.5"
            >
              <span className="h-4 w-4 rounded flex-shrink-0" style={{ background: c.fill, border: `2px solid ${c.stroke}` }} />
              <span className="text-gray-800 dark:text-gray-100">{VEHICLE_LABEL[t]}</span>
              <span className={`tabular-nums font-extrabold ${state === 'ok' ? 'text-green-700 dark:text-green-400' : state === 'none' ? 'text-gray-900 dark:text-white' : 'text-red-600'}`}>
                {d}{reg !== null && <span className="font-semibold text-gray-500"> / {reg}</span>}
              </span>
            </button>

            {onSaveType && d > 0 && (
              isSavedNow ? (
                <span className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-400 text-xs font-bold">
                  <Check className="h-3 w-3" /> Saved
                </span>
              ) : (
                <button
                  type="button"
                  onClick={(e) => { e.stopPropagation(); onSaveType(t); }}
                  disabled={isSaving}
                  title={`Save your ${VEHICLE_LABEL[t]} slots now, then move on to the next vehicle type`}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-teal-600 hover:bg-teal-700 disabled:opacity-60 text-white text-xs font-bold transition-colors"
                >
                  {isSaving ? <Loader2 className="h-3 w-3 animate-spin" /> : <Save className="h-3 w-3" />} Save
                </button>
              )
            )}
          </div>
        );
      })}
      {registered && !registered.perType && (
        <span className={`text-sm font-semibold ${registered.total === designedTotal ? 'text-green-700' : 'text-red-600'}`}>
          Total {designedTotal} / {registered.total}
        </span>
      )}
      <span className="ml-auto text-xs font-semibold">
        {!registered ? null : mismatches.length ? (
          <span className="inline-flex items-center gap-1 text-red-600"><AlertTriangle className="h-3.5 w-3.5" /> Doesn't match your registered capacity</span>
        ) : (
          <span className="inline-flex items-center gap-1 text-green-700 dark:text-green-400"><CheckCircle2 className="h-3.5 w-3.5" /> Matches your registered capacity</span>
        )}
      </span>
    </div>
  );
}
