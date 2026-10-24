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
}

export function SlotLegend({ statuses }: { statuses: Exclude<SlotVisualStatus, 'design'>[] }) {
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-gray-600 dark:text-gray-300">
      {statuses.map((s) => (
        <span key={s} className="inline-flex items-center gap-1.5">
          <span className="h-3.5 w-3.5 rounded border" style={{ background: STATUS_COLORS[s].fill, borderColor: STATUS_COLORS[s].stroke }} />
          {STATUS_COLORS[s].label}
        </span>
      ))}
    </div>
  );
}

export default function SlotMap({ levels, slotInfo, onSlotClick, activeLevelId, onLevelChange, levelBadges, height = 460 }: SlotMapProps) {
  const sorted = useMemo(() => [...levels].sort((a, b) => a.order - b.order), [levels]);
  const [ownLevel, setOwnLevel] = useState(sorted[0]?.id);
  const levelId = activeLevelId ?? ownLevel;
  const level = sorted.find((l) => l.id === levelId) || sorted[0];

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
    const b = levelBounds(level.elements);
    const pad = 24;
    const bw = Math.max(1, b.x2 - b.x1);
    const bh = Math.max(1, b.y2 - b.y1);
    const scale = Math.min((width - pad * 2) / bw, (height - pad * 2) / bh, 2);
    setView({
      scale,
      x: pad - b.x1 * scale + (width - pad * 2 - bw * scale) / 2,
      y: pad - b.y1 * scale + (height - pad * 2 - bh * scale) / 2,
    });
  };

  // Re-fit whenever the level or container size changes
  useEffect(fit, [level?.id, width, height, level?.elements.length]); // eslint-disable-line react-hooks/exhaustive-deps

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
              className={`flex-shrink-0 min-w-[72px] px-4 py-2 rounded-xl border-2 text-sm font-bold transition-colors ${
                l.id === level.id
                  ? 'border-teal-600 bg-teal-50 text-teal-800 dark:bg-teal-900/30 dark:text-teal-200'
                  : 'border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300 hover:border-teal-400'
              }`}
            >
              {l.name}
              {levelBadges?.[l.id] && <span className="block text-[11px] font-semibold opacity-75">{levelBadges[l.id]}</span>}
            </button>
          ))}
        </div>
      )}

      <div ref={wrapRef} className="relative rounded-2xl border border-gray-200 dark:border-gray-700 bg-slate-50 dark:bg-gray-800 overflow-hidden" style={{ height }}>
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
            {level.elements.map((el) => (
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
        <div className="absolute right-3 bottom-3 flex flex-col gap-1.5">
          {[
            { icon: Plus, label: 'Zoom in', fn: () => zoom(1.25) },
            { icon: Minus, label: 'Zoom out', fn: () => zoom(0.8) },
            { icon: Maximize2, label: 'Fit to screen', fn: fit },
          ].map(({ icon: Icon, label, fn }) => (
            <button key={label} onClick={fn} aria-label={label} title={label}
              className="h-10 w-10 flex items-center justify-center rounded-xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 shadow-sm text-gray-700 dark:text-gray-200 hover:bg-gray-50">
              <Icon className="h-4 w-4" />
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
