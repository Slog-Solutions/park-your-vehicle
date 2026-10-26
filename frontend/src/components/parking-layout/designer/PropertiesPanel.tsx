// Right-hand panel: edit the selected shape or slot group, or see level totals.
import React from 'react';
import { Copy, Trash2, ArrowUpToLine, ArrowDownToLine, RotateCcw, RotateCw } from 'lucide-react';
import type { LayoutElement, Level, SlotGroup, VehicleType } from '../types';
import { SLOT_TAGS, VEHICLE_LABEL, isSlotElement } from '../types';
import { groupCount, slotLabel, MAX_SLOTS_PER_GROUP } from '../slotLabels';

const COLORS = ['#334155', '#dc2626', '#16a34a', '#2563eb', '#ea580c', '#7c3aed', '#0d9488'];
const FILLS = ['transparent', '#fee2e2', '#dcfce7', '#dbeafe', '#fef9c3', '#f1f5f9', '#e2e8f0'];

const label = 'block text-xs font-semibold text-gray-500 dark:text-gray-400 mb-1';
const input =
  'w-full px-2.5 py-2 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500';

export function levelTotals(level: Level | undefined) {
  const t: Record<VehicleType, number> = { twoWheeler: 0, fourWheeler: 0, heavyWheeler: 0 };
  level?.elements.forEach((el) => {
    if (!isSlotElement(el)) return;
    const n = groupCount(el) - (el.slotGroup!.disabled?.length || 0);
    t[el.slotGroup!.vehicleType] += Math.max(0, n);
  });
  return t;
}

function Num({ value, onChange, min, max, step = 1 }: { value: number; onChange: (v: number) => void; min?: number; max?: number; step?: number }) {
  return (
    <input
      type="number"
      className={input}
      value={Number.isFinite(value) ? value : ''}
      min={min}
      max={max}
      step={step}
      onChange={(e) => {
        const v = Number(e.target.value);
        if (Number.isFinite(v)) onChange(Math.min(max ?? Infinity, Math.max(min ?? -Infinity, v)));
      }}
    />
  );
}

interface Props {
  level: Level | undefined;
  allLevels: Level[];
  selected: LayoutElement[];
  onChange: (id: string, patch: Partial<LayoutElement>) => void;
  onDelete: () => void;
  onDuplicate: () => void;
  onOrder: (dir: 'front' | 'back') => void;
}

export default function PropertiesPanel({ level, allLevels, selected, onChange, onDelete, onDuplicate, onOrder }: Props) {
  if (selected.length === 0) {
    const t = levelTotals(level);
    const all = allLevels.reduce((n, l) => { const x = levelTotals(l); return n + x.twoWheeler + x.fourWheeler + x.heavyWheeler; }, 0);
    return (
      <div className="space-y-4 text-sm">
        <div>
          <h3 className="font-bold text-gray-900 dark:text-white">Level {level?.name}</h3>
          <ul className="mt-2 space-y-1 text-gray-600 dark:text-gray-300">
            {(Object.keys(t) as VehicleType[]).map((k) => (
              <li key={k} className="flex justify-between"><span>{VEHICLE_LABEL[k]}</span><b>{t[k]}</b></li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-gray-500">All levels: <b>{all}</b> slots</p>
        </div>
        <div className="p-3 rounded-xl bg-teal-50 dark:bg-teal-900/20 text-teal-900 dark:text-teal-200 text-xs space-y-1.5">
          <p className="font-bold">How to build your layout</p>
          <p>1. Draw the shape of your parking with rectangles, circles, curves and arrows.</p>
          <p>2. Add <b>slot strips</b> along each lane (or a curved <b>slot arc</b>), then set how many slots and the lane letter.</p>
          <p>3. Add levels (L1, L2…) if your parking has floors.</p>
          <p>4. Press <b>Publish</b> to make the slots live.</p>
        </div>
      </div>
    );
  }

  if (selected.length > 1) {
    return (
      <div className="space-y-3 text-sm">
        <p className="font-bold text-gray-900 dark:text-white">{selected.length} items selected</p>
        <Actions onDelete={onDelete} onDuplicate={onDuplicate} onOrder={onOrder} />
      </div>
    );
  }

  const el = selected[0];
  const set = (patch: Partial<LayoutElement>) => onChange(el.id, patch);
  const g = el.slotGroup;
  const setG = (patch: Partial<SlotGroup>) => set({ slotGroup: { ...(g as SlotGroup), ...patch } });
  const isSlot = isSlotElement(el);
  const count = isSlot ? groupCount(el) : 0;

  return (
    <div className="space-y-4 text-sm">
      <div className="flex items-center justify-between">
        <p className="font-bold text-gray-900 dark:text-white">{TYPE_NAME[el.type] || el.type}</p>
        {isSlot && <span className="text-xs font-semibold text-teal-700 dark:text-teal-300">{count - (g!.disabled?.length || 0)} slots</span>}
      </div>

      {isSlot && g && (
        <div className="space-y-3">
          <div>
            <span className={label}>Vehicle type</span>
            <div className="grid grid-cols-3 gap-1">
              {(Object.keys(VEHICLE_LABEL) as VehicleType[]).map((v) => (
                <button key={v} onClick={() => setG({ vehicleType: v })}
                  className={`py-1.5 rounded-lg text-xs font-bold border ${g.vehicleType === v ? 'bg-teal-600 text-white border-teal-600' : 'border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-200'}`}>
                  {VEHICLE_LABEL[v]}
                </button>
              ))}
            </div>
          </div>

          {el.type === 'slot' ? (
            <div>
              <span className={label}>Slot name</span>
              <input className={input} value={g.customLabel ?? slotLabel({ ...g, customLabel: '' }, 0)} maxLength={12}
                onChange={(e) => setG({ customLabel: e.target.value })} />
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              <div>
                <span className={label}>Lane letter / prefix</span>
                <input className={input} value={g.prefix} maxLength={6} onChange={(e) => setG({ prefix: e.target.value.toUpperCase() })} />
              </div>
              <div>
                <span className={label}>Start number</span>
                <Num value={g.start} min={0} max={9999} onChange={(v) => setG({ start: v })} />
              </div>
              <div>
                <span className={label}>Digits</span>
                <select className={input} value={g.pad} onChange={(e) => setG({ pad: Number(e.target.value) })}>
                  <option value={0}>1, 2, 3</option>
                  <option value={2}>01, 02</option>
                  <option value={3}>001, 002</option>
                </select>
              </div>
              <div>
                <span className={label}>Separator</span>
                <select className={input} value={g.separator} onChange={(e) => setG({ separator: e.target.value })}>
                  <option value="-">A-01</option>
                  <option value="">A01</option>
                  <option value=" ">A 01</option>
                </select>
              </div>
            </div>
          )}

          {(el.type === 'slotStrip' || el.type === 'slotArc') && (
            <div>
              <span className={label}>Number of slots</span>
              <div className="flex gap-1">
                <button className="px-3 rounded-lg border border-gray-300 dark:border-gray-600 font-bold" onClick={() => setG({ count: Math.max(1, (g.count || 1) - 1), disabled: (g.disabled || []).filter((i) => i < (g.count || 1) - 1) })}>−</button>
                <Num value={g.count || 1} min={1} max={MAX_SLOTS_PER_GROUP} onChange={(v) => setG({ count: v, disabled: (g.disabled || []).filter((i) => i < v) })} />
                <button className="px-3 rounded-lg border border-gray-300 dark:border-gray-600 font-bold" onClick={() => setG({ count: Math.min(MAX_SLOTS_PER_GROUP, (g.count || 1) + 1) })}>+</button>
              </div>
            </div>
          )}

          {el.type === 'slotGrid' && (
            <div className="grid grid-cols-2 gap-2">
              <div><span className={label}>Rows</span><Num value={g.rows || 1} min={1} max={50} onChange={(v) => setG({ rows: v, disabled: [] })} /></div>
              <div><span className={label}>Columns</span><Num value={g.cols || 1} min={1} max={50} onChange={(v) => setG({ cols: v, disabled: [] })} /></div>
            </div>
          )}

          {el.type === 'slotStrip' && (
            <div>
              <span className={label}>Split direction</span>
              <select className={input} value={g.direction || 'auto'} onChange={(e) => setG({ direction: e.target.value as SlotGroup['direction'] })}>
                <option value="auto">Along the longer side</option>
                <option value="horizontal">Side by side (→)</option>
                <option value="vertical">Top to bottom (↓)</option>
              </select>
            </div>
          )}

          {el.type === 'slotArc' && (
            <div className="grid grid-cols-2 gap-2">
              <div><span className={label}>Inner radius</span><Num value={el.innerRadius || 0} min={0} max={5000} onChange={(v) => set({ innerRadius: Math.min(v, (el.outerRadius || 1) - 10) })} /></div>
              <div><span className={label}>Outer radius</span><Num value={el.outerRadius || 0} min={20} max={5000} onChange={(v) => set({ outerRadius: Math.max(v, (el.innerRadius || 0) + 10) })} /></div>
              <div><span className={label}>Start angle°</span><Num value={el.startAngle || 0} min={-360} max={360} onChange={(v) => set({ startAngle: v })} /></div>
              <div><span className={label}>Curve length°</span><Num value={el.sweep || 180} min={10} max={360} onChange={(v) => set({ sweep: v })} /></div>
            </div>
          )}

          {el.type !== 'slot' && (
            <label className="flex items-center gap-2 text-gray-700 dark:text-gray-200">
              <input type="checkbox" className="h-4 w-4 accent-teal-600" checked={!!g.reverse} onChange={(e) => setG({ reverse: e.target.checked })} />
              Number from the other end
            </label>
          )}

          <div>
            <span className={label}>Tags</span>
            <div className="flex flex-wrap gap-1.5">
              {SLOT_TAGS.map((t) => {
                const on = g.tags?.includes(t.id);
                return (
                  <button key={t.id} onClick={() => setG({ tags: on ? g.tags.filter((x) => x !== t.id) : [...(g.tags || []), t.id] })}
                    className={`px-2 py-1 rounded-full text-xs font-semibold border ${on ? 'bg-teal-600 text-white border-teal-600' : 'border-gray-300 dark:border-gray-600 text-gray-600 dark:text-gray-300'}`}>
                    {t.label}
                  </button>
                );
              })}
            </div>
          </div>

          {count > 1 && count <= 120 && (
            <div>
              <span className={label}>Slots (tap to switch one off, e.g. a pillar)</span>
              <div className="flex flex-wrap gap-1 max-h-40 overflow-y-auto">
                {Array.from({ length: count }, (_, i) => {
                  const off = g.disabled?.includes(i);
                  return (
                    <button key={i} onClick={() => setG({ disabled: off ? g.disabled.filter((x) => x !== i) : [...(g.disabled || []), i] })}
                      className={`px-1.5 py-0.5 rounded text-[11px] font-mono border ${off ? 'line-through text-gray-400 border-dashed border-gray-300' : 'border-teal-300 text-teal-800 dark:text-teal-200'}`}>
                      {slotLabel(g, i)}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {(el.type === 'text' || el.type === 'entry' || el.type === 'exit') && (
        <div>
          <span className={label}>Text</span>
          <input className={input} value={el.text || ''} maxLength={60} onChange={(e) => set({ text: e.target.value })} />
        </div>
      )}

      {!isSlot && el.type !== 'entry' && el.type !== 'exit' && (
        <div className="space-y-3">
          <div>
            <span className={label}>{el.type === 'text' ? 'Colour' : 'Line colour'}</span>
            <div className="flex gap-1.5">
              {COLORS.map((c) => (
                <button key={c} aria-label={`Colour ${c}`} onClick={() => set({ stroke: c })}
                  className={`h-7 w-7 rounded-lg border-2 ${el.stroke === c ? 'border-gray-900 dark:border-white' : 'border-transparent'}`} style={{ background: c }} />
              ))}
            </div>
          </div>
          {['rect', 'ellipse', 'polygon'].includes(el.type) && (
            <div>
              <span className={label}>Fill</span>
              <div className="flex gap-1.5">
                {FILLS.map((c) => (
                  <button key={c} aria-label={`Fill ${c}`} onClick={() => set({ fill: c })}
                    className={`h-7 w-7 rounded-lg border-2 ${(el.fill || 'transparent') === c ? 'border-gray-900 dark:border-white' : 'border-gray-200 dark:border-gray-600'}`}
                    style={{ background: c === 'transparent' ? 'repeating-conic-gradient(#e5e7eb 0 25%, #fff 0 50%) 50% / 10px 10px' : c }} />
                ))}
              </div>
            </div>
          )}
          {el.type === 'text' ? (
            <div><span className={label}>Size</span><Num value={el.fontSize || 22} min={8} max={120} onChange={(v) => set({ fontSize: v })} /></div>
          ) : (
            <div className="flex items-center gap-3">
              <div className="flex-1"><span className={label}>Line width</span><Num value={el.strokeWidth ?? 2} min={1} max={12} onChange={(v) => set({ strokeWidth: v })} /></div>
              <label className="flex items-center gap-2 mt-5 text-gray-700 dark:text-gray-200">
                <input type="checkbox" className="h-4 w-4 accent-teal-600" checked={!!el.dashed} onChange={(e) => set({ dashed: e.target.checked })} /> Dashed
              </label>
            </div>
          )}
        </div>
      )}

      {!isSlot && (
        <div>
          <span className={label}>Visible for</span>
          <div className="grid grid-cols-4 gap-1">
            <button
              type="button"
              onClick={() => set({ ownerType: undefined })}
              className={`py-1.5 rounded-lg text-xs font-bold border ${!el.ownerType ? 'bg-teal-600 text-white border-teal-600' : 'border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-200'}`}
            >
              All
            </button>
            {(Object.keys(VEHICLE_LABEL) as VehicleType[]).map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => set({ ownerType: v })}
                className={`py-1.5 rounded-lg text-xs font-bold border ${el.ownerType === v ? 'bg-teal-600 text-white border-teal-600' : 'border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-200'}`}
              >
                {VEHICLE_LABEL[v]}
              </button>
            ))}
          </div>
        </div>
      )}

      <RotationControl value={el.rotation || 0} onChange={(v) => set({ rotation: v })} />

      <Actions onDelete={onDelete} onDuplicate={onDuplicate} onOrder={onOrder} />
    </div>
  );
}

const normalizeDeg = (v: number) => ((v % 360) + 360) % 360;

/** Rotate by clicking (no typing): step buttons, quick-angle presets, and a drag dial. */
function RotationControl({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  const deg = normalizeDeg(Math.round(value));
  const dialRef = React.useRef<HTMLDivElement>(null);
  const [dragging, setDragging] = React.useState(false);

  const angleFromEvent = (clientX: number, clientY: number) => {
    const el = dialRef.current;
    if (!el) return deg;
    const r = el.getBoundingClientRect();
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;
    const rad = Math.atan2(clientY - cy, clientX - cx);
    return normalizeDeg(Math.round((rad * 180) / Math.PI) + 90);
  };

  const startDrag = (e: React.PointerEvent) => {
    e.preventDefault();
    setDragging(true);
    (e.target as Element).setPointerCapture(e.pointerId);
    onChange(angleFromEvent(e.clientX, e.clientY));
  };
  const onDrag = (e: React.PointerEvent) => {
    if (!dragging) return;
    const raw = angleFromEvent(e.clientX, e.clientY);
    onChange(e.shiftKey ? Math.round(raw / 15) * 15 : raw);
  };

  return (
    <div>
      <div className="flex items-center justify-between mb-1">
        <span className={label}>Rotation</span>
        <span className="text-xs font-bold text-gray-700 dark:text-gray-200 tabular-nums">{deg}°</span>
      </div>
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => onChange(normalizeDeg(deg - 15))}
          title="Rotate left 15° (hold Shift to drag the dial in 15° steps)"
          className="h-9 w-9 flex-shrink-0 flex items-center justify-center rounded-lg border border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-800"
        >
          <RotateCcw className="h-4 w-4" />
        </button>

        {/* Drag dial: click or drag the dot around the ring to set the angle */}
        <div
          ref={dialRef}
          onPointerDown={startDrag}
          onPointerMove={onDrag}
          onPointerUp={() => setDragging(false)}
          role="slider"
          aria-label="Rotation"
          aria-valuenow={deg}
          aria-valuemin={0}
          aria-valuemax={359}
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'ArrowLeft') onChange(normalizeDeg(deg - 15));
            if (e.key === 'ArrowRight') onChange(normalizeDeg(deg + 15));
          }}
          className="relative h-9 w-9 flex-shrink-0 rounded-full border-2 border-teal-500 bg-white dark:bg-gray-800 cursor-pointer touch-none"
        >
          <span className="absolute left-1/2 top-1/2 h-3 w-0.5 bg-gray-300 dark:bg-gray-600 -translate-x-1/2 -translate-y-full origin-bottom" />
          <span
            className="absolute h-2 w-2 rounded-full bg-teal-600"
            style={{
              left: `calc(50% + ${Math.sin((deg * Math.PI) / 180) * 13}px - 4px)`,
              top: `calc(50% - ${Math.cos((deg * Math.PI) / 180) * 13}px - 4px)`,
            }}
          />
        </div>

        <button
          type="button"
          onClick={() => onChange(normalizeDeg(deg + 15))}
          title="Rotate right 15°"
          className="h-9 w-9 flex-shrink-0 flex items-center justify-center rounded-lg border border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-800"
        >
          <RotateCw className="h-4 w-4" />
        </button>

        <div className="flex-1 flex gap-1">
          {[0, 90, 180, 270].map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => onChange(p)}
              className={`flex-1 py-2 rounded-lg text-xs font-bold border ${deg === p ? 'bg-teal-600 text-white border-teal-600' : 'border-gray-300 dark:border-gray-600 text-gray-600 dark:text-gray-300'}`}
            >
              {p}°
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

function Actions({ onDelete, onDuplicate, onOrder }: Pick<Props, 'onDelete' | 'onDuplicate' | 'onOrder'>) {
  const btn = 'flex-1 inline-flex items-center justify-center gap-1 py-2 rounded-lg border border-gray-300 dark:border-gray-600 text-xs font-semibold text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-800';
  return (
    <div className="space-y-2 pt-2 border-t border-gray-200 dark:border-gray-700">
      <div className="flex gap-2">
        <button className={btn} onClick={onDuplicate} title="Ctrl+D"><Copy className="h-3.5 w-3.5" /> Duplicate</button>
        <button className={btn + ' !text-red-600 !border-red-200'} onClick={onDelete} title="Delete"><Trash2 className="h-3.5 w-3.5" /> Delete</button>
      </div>
      <div className="flex gap-2">
        <button className={btn} onClick={() => onOrder('front')}><ArrowUpToLine className="h-3.5 w-3.5" /> To front</button>
        <button className={btn} onClick={() => onOrder('back')}><ArrowDownToLine className="h-3.5 w-3.5" /> To back</button>
      </div>
    </div>
  );
}

const TYPE_NAME: Record<string, string> = {
  rect: 'Rectangle', ellipse: 'Circle / ellipse', polygon: 'Shape', curve: 'Curve', line: 'Line', arrow: 'Arrow',
  text: 'Text', entry: 'Entry', exit: 'Exit', slotStrip: 'Slot strip (lane)', slotArc: 'Curved slots', slotGrid: 'Slot grid', slot: 'Single slot',
};
