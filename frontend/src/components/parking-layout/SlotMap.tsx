// Read-only view of a published layout with slots coloured by status.
// Used by the slot control panel and the buyer slot picker.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Layer, Stage } from 'react-konva';
import { Maximize2, Minus, Plus } from 'lucide-react';
import type { Level, SlotVisualStatus } from './types';
import { ElementNode, STATUS_COLORS } from './Shapes';
import { levelBounds } from './geometry';
import { isSlotElement } from './types';

export interface SlotMapProps {
  levels: Level[];
  /** status (and optional second line) per slot key; keys not present render as unavailable */
  slotInfo: Map<string, { status: SlotVisualStatus; subLabel?: string }>;
  onSlotClick?: (key: string) => void;
  activeLevelId?: string;
  onLevelChange?: (levelId: string) => void;
  /** e.g. { L1: '12 free' } shown under each level tab */
  levelBadges?: Record<string, string>;
  height?: number;
  /** Filter to a specific vehicle type so buyers only see their vehicle type's slots */
  vehicleType?: string;
}

export function SlotLegend({ statuses }: { statuses: Exclude<SlotVisualStatus, 'design'>[] }) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-xs font-semibold text-slate-600">
      {statuses.map((s) => {
        const c = STATUS_COLORS[s];
        return (
          <span key={s} className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-200 text-slate-700">
            <span
              className="h-3.5 w-3.5 rounded-md border shadow-2xs"
              style={{ background: c.fill, borderColor: c.stroke }}
            />
            <span>{c.label}</span>
          </span>
        );
      })}
    </div>
  );
}

export default function SlotMap({
  levels,
  slotInfo,
  onSlotClick,
  activeLevelId,
  onLevelChange,
  levelBadges,
  height = 420,
  vehicleType,
}: SlotMapProps) {
  const sorted = useMemo(() => [...levels].sort((a, b) => a.order - b.order), [levels]);
  const [ownLevel, setOwnLevel] = useState(sorted[0]?.id);
  const levelId = activeLevelId ?? ownLevel;
  const level = sorted.find((l) => l.id === levelId) || sorted[0];

  const normalizedType = useMemo(() => {
    if (!vehicleType) return undefined;
    const s = vehicleType.toLowerCase();
    if (s.includes('two') || s.includes('2w') || s.includes('bike') || s.includes('scooter') || s === 'twowheeler') return 'twoWheeler';
    if (s.includes('heavy') || s.includes('hv') || s.includes('truck') || s.includes('bus') || s === 'heavywheeler') return 'heavyWheeler';
    if (s.includes('four') || s.includes('4w') || s.includes('car') || s === 'fourwheeler') return 'fourWheeler';
    return vehicleType;
  }, [vehicleType]);

  const visibleElements = useMemo(() => {
    if (!level) return [];
    if (!normalizedType) return level.elements;
    return level.elements.filter((el) => {
      if (isSlotElement(el)) {
        return el.slotGroup?.vehicleType === normalizedType;
      }
      if (el.ownerType) {
        return el.ownerType === normalizedType;
      }
      return true; // shared decor / walls / text
    });
  }, [level, normalizedType]);

  const wrapRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(600);
  const [view, setView] = useState({ scale: 1, x: 0, y: 0 });

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setWidth(el.clientWidth));
    ro.observe(el);
    setWidth(el.clientWidth);
    return () => ro.disconnect();
  }, []);

  const fit = () => {
    if (!level) return;
    const targets = visibleElements.length ? visibleElements : level.elements;
    if (!targets.length) return;
    const b = levelBounds(targets);
    const pad = 36;
    const bw = Math.max(1, b.x2 - b.x1);
    const bh = Math.max(1, b.y2 - b.y1);
    const scale = Math.min((width - pad * 2) / bw, (height - pad * 2) / bh, 1.8);
    setView({
      scale,
      x: pad - b.x1 * scale + (width - pad * 2 - bw * scale) / 2,
      y: pad - b.y1 * scale + (height - pad * 2 - bh * scale) / 2,
    });
  };

  // Re-fit whenever the level, size, or filtered elements change
  useEffect(fit, [level?.id, width, height, visibleElements.length, normalizedType]); // eslint-disable-line react-hooks/exhaustive-deps

  const zoom = (factor: number) =>
    setView((v) => {
      const scale = Math.min(6, Math.max(0.15, v.scale * factor));
      const cx = width / 2, cy = height / 2;
      return { scale, x: cx - ((cx - v.x) / v.scale) * scale, y: cy - ((cy - v.y) / v.scale) * scale };
    });

  const changeLevel = (id: string) => {
    setOwnLevel(id);
    onLevelChange?.(id);
  };

  if (!level) {
    return <p className="p-6 text-sm text-gray-500 text-center">No layout to show.</p>;
  }

  return (
    <div className="space-y-3">
      {sorted.length > 1 && (
        <div className="flex gap-2 overflow-x-auto pb-1" role="tablist" aria-label="Levels">
          {sorted.map((l) => (
            <button
              key={l.id}
              role="tab"
              aria-selected={l.id === level.id}
              onClick={() => changeLevel(l.id)}
              className={`flex-shrink-0 min-w-[72px] px-3.5 py-1.5 rounded-xl border text-xs font-bold transition-all ${
                l.id === level.id
                  ? 'border-emerald-600 bg-emerald-50 text-emerald-800 shadow-xs'
                  : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'
              }`}
            >
              {l.name}
              {levelBadges?.[l.id] && <span className="block text-[10px] font-medium text-slate-500">{levelBadges[l.id]}</span>}
            </button>
          ))}
        </div>
      )}

      <div
        ref={wrapRef}
        className="relative rounded-2xl border border-slate-200/90 overflow-hidden shadow-inner"
        style={{
          height,
          backgroundColor: '#f8fafc',
          backgroundImage: 'radial-gradient(#cbd5e1 1.2px, transparent 1.2px)',
          backgroundSize: '20px 20px',
        }}
      >
        <Stage
          width={width}
          height={height}
          x={view.x}
          y={view.y}
          scaleX={view.scale}
          scaleY={view.scale}
          draggable
          onDragEnd={(e) => { if (e.target === e.target.getStage()) setView((v) => ({ ...v, x: e.target.x(), y: e.target.y() })); }}
          onWheel={(e) => {
            e.evt.preventDefault();
            zoom(e.evt.deltaY > 0 ? 1 / 1.1 : 1.1);
          }}
        >
          <Layer>
            {visibleElements.map((el) => (
              <ElementNode
                key={el.id}
                el={el}
                statusOf={isSlotElement(el) ? (key) => slotInfo.get(key)?.status ?? 'other' : undefined}
                subLabelOf={(key) => slotInfo.get(key)?.subLabel}
                onCellClick={onSlotClick ? (key) => { if (slotInfo.has(key)) onSlotClick(key); } : undefined}
                groupProps={{ listening: isSlotElement(el) }}
              />
            ))}
          </Layer>
        </Stage>
        <div className="absolute right-3 bottom-3 flex flex-col gap-1.5 z-10">
          {[
            { icon: Plus, label: 'Zoom in', fn: () => zoom(1.25) },
            { icon: Minus, label: 'Zoom out', fn: () => zoom(0.8) },
            { icon: Maximize2, label: 'Fit to screen', fn: fit },
          ].map(({ icon: Icon, label, fn }) => (
            <button
              key={label}
              onClick={fn}
              aria-label={label}
              title={label}
              type="button"
              className="h-9 w-9 flex items-center justify-center rounded-xl bg-white/95 backdrop-blur-xs border border-slate-200/90 shadow-sm text-slate-700 hover:text-slate-900 hover:bg-slate-50 transition-colors"
            >
              <Icon className="h-4 w-4" />
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
