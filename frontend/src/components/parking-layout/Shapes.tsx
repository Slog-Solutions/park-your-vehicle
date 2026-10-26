// Renders one layout element with Konva. Shared by the designer (editable)
// and the read-only slot map (control panel + buyer picker).
import { forwardRef } from 'react';
import type Konva from 'konva';
import { Arc, Arrow, Ellipse, Group, Line, Rect, Text } from 'react-konva';
import type { LayoutElement, SlotVisualStatus } from './types';
import { slotCells, type Cell } from './geometry';
import { slotKey, slotLabel } from './slotLabels';

export const VEHICLE_COLORS: Record<string, { fill: string; stroke: string; text: string }> = {
  fourWheeler: { fill: '#ccfbf1', stroke: '#0d9488', text: '#115e59' },
  twoWheeler: { fill: '#dbeafe', stroke: '#2563eb', text: '#1e3a8a' },
  heavyWheeler: { fill: '#ede9fe', stroke: '#7c3aed', text: '#4c1d95' },
};

export const STATUS_COLORS: Record<Exclude<SlotVisualStatus, 'design'>, { fill: string; stroke: string; text: string; label: string }> = {
  free: { fill: '#dcfce7', stroke: '#16a34a', text: '#14532d', label: 'Free' },
  taken: { fill: '#e5e7eb', stroke: '#9ca3af', text: '#6b7280', label: 'Taken' },
  other: { fill: '#f8fafc', stroke: '#e2e8f0', text: '#cbd5e1', label: 'Other vehicle type' },
  selected: { fill: '#0d9488', stroke: '#0f766e', text: '#ffffff', label: 'Your slot' },
  occupied: { fill: '#fecaca', stroke: '#dc2626', text: '#7f1d1d', label: 'Parked' },
  booked: { fill: '#fde68a', stroke: '#d97706', text: '#78350f', label: 'Booked' },
  arriving: { fill: '#bfdbfe', stroke: '#2563eb', text: '#1e3a8a', label: 'Arriving within 1 hr' },
  overdue: { fill: '#f87171', stroke: '#991b1b', text: '#ffffff', label: 'Overdue' },
  blocked: { fill: '#d1d5db', stroke: '#4b5563', text: '#374151', label: 'Blocked' },
};

const DISABLED = { fill: '#f3f4f6', stroke: '#d1d5db', text: '#9ca3af' };

export interface ElementNodeProps {
  el: LayoutElement;
  /** Status per slot key; undefined key → designer colours. */
  statusOf?: (key: string) => SlotVisualStatus | undefined;
  /** Override cell labels (e.g. vehicle number in the control panel). */
  subLabelOf?: (key: string) => string | undefined;
  onCellClick?: (key: string, index: number) => void;
  selected?: boolean;
  groupProps?: Partial<Konva.GroupConfig> & Record<string, any>;
}

function CellNode({
  el, cell, status, subLabel, onClick,
}: {
  el: LayoutElement;
  cell: Cell;
  status: SlotVisualStatus | undefined;
  subLabel?: string;
  onClick?: () => void;
}) {
  const g = el.slotGroup!;
  const disabled = g.disabled?.includes(cell.index);
  const palette =
    disabled && (!status || status === 'design')
      ? DISABLED
      : status && status !== 'design'
        ? STATUS_COLORS[status]
        : VEHICLE_COLORS[g.vehicleType] || VEHICLE_COLORS.fourWheeler;
  const label = slotLabel(g, cell.index);
  const interactive = !!onClick && status !== 'other';
  const handlers = interactive
    ? {
        onClick,
        onTap: onClick,
        onMouseEnter: (e: any) => { const s = e.target.getStage(); if (s) s.container().style.cursor = 'pointer'; },
        onMouseLeave: (e: any) => { const s = e.target.getStage(); if (s) s.container().style.cursor = ''; },
      }
    : {};

  if (cell.kind === 'arc') {
    const fs = Math.max(8, Math.min(14, (cell.outerRadius - cell.innerRadius) * 0.25));
    return (
      <Group {...handlers}>
        <Arc
          innerRadius={cell.innerRadius}
          outerRadius={cell.outerRadius}
          angle={cell.angle}
          rotation={cell.rotation}
          fill={palette.fill}
          stroke={palette.stroke}
          strokeWidth={1.5}
          dash={disabled ? [4, 4] : undefined}
        />
        <Text
          x={cell.labelX - 40}
          y={cell.labelY - fs / 2 - (subLabel ? fs / 2 : 0)}
          width={80}
          align="center"
          text={subLabel ? `${label}\n${subLabel}` : label}
          fontSize={fs}
          fontStyle="bold"
          fill={palette.text}
          listening={false}
        />
      </Group>
    );
  }

  const vertical = cell.h > cell.w * 1.4;
  const shortSide = Math.min(cell.w, cell.h);
  const fs = Math.max(8, Math.min(18, shortSide * 0.32));
  const text = subLabel ? `${label}\n${subLabel}` : label;
  return (
    <Group {...handlers}>
      <Rect
        x={cell.x}
        y={cell.y}
        width={cell.w}
        height={cell.h}
        fill={palette.fill}
        stroke={palette.stroke}
        strokeWidth={1.5}
        dash={disabled ? [4, 4] : undefined}
        cornerRadius={3}
      />
      {vertical ? (
        <Text
          x={cell.x}
          y={cell.y + cell.h}
          width={cell.h}
          height={cell.w}
          rotation={-90}
          align="center"
          verticalAlign="middle"
          text={text}
          fontSize={fs}
          fontStyle="bold"
          fill={palette.text}
          listening={false}
        />
      ) : (
        <Text
          x={cell.x}
          y={cell.y}
          width={cell.w}
          height={cell.h}
          align="center"
          verticalAlign="middle"
          text={text}
          fontSize={fs}
          fontStyle="bold"
          fill={palette.text}
          listening={false}
        />
      )}
    </Group>
  );
}

export const ElementNode = forwardRef<Konva.Group, ElementNodeProps>(function ElementNode(
  { el, statusOf, subLabelOf, onCellClick, selected, groupProps },
  ref
) {
  const stroke = el.stroke || '#334155';
  const sw = el.strokeWidth ?? 2;
  const dash = el.dashed ? [10, 6] : undefined;
  const w = el.w || 0;
  const h = el.h || 0;
  const highlight = selected ? { shadowColor: '#0d9488', shadowBlur: 12, shadowOpacity: 0.6 } : {};

  let body: React.ReactNode = null;
  switch (el.type) {
    case 'rect':
      body = <Rect width={w} height={h} fill={el.fill || 'transparent'} stroke={stroke} strokeWidth={sw} dash={dash} cornerRadius={6} {...highlight} />;
      break;
    case 'ellipse':
      body = <Ellipse x={w / 2} y={h / 2} radiusX={w / 2} radiusY={h / 2} fill={el.fill || 'transparent'} stroke={stroke} strokeWidth={sw} dash={dash} {...highlight} />;
      break;
    case 'polygon':
    case 'curve':
      body = (
        <Line
          points={el.points || []}
          closed={el.type === 'polygon'}
          tension={el.type === 'curve' ? 0.5 : 0}
          fill={el.type === 'polygon' ? el.fill || 'transparent' : undefined}
          stroke={stroke}
          strokeWidth={sw}
          dash={dash}
          lineCap="round"
          lineJoin="round"
          hitStrokeWidth={16}
          {...highlight}
        />
      );
      break;
    case 'line':
      body = <Line points={el.points || []} stroke={stroke} strokeWidth={sw} dash={dash} lineCap="round" hitStrokeWidth={16} {...highlight} />;
      break;
    case 'arrow':
      body = (
        <Arrow
          points={el.points || []}
          stroke={el.stroke || '#2563eb'}
          fill={el.stroke || '#2563eb'}
          strokeWidth={sw}
          dash={dash}
          tension={(el.points?.length || 0) > 4 ? 0.4 : 0}
          pointerLength={12}
          pointerWidth={12}
          lineCap="round"
          hitStrokeWidth={16}
          {...highlight}
        />
      );
      break;
    case 'text':
      body = <Text text={el.text || 'Text'} width={w || undefined} fontSize={el.fontSize || 22} fontStyle="bold" fill={el.stroke || '#0f172a'} {...highlight} />;
      break;
    case 'entry':
    case 'exit': {
      const c = el.type === 'entry' ? '#16a34a' : '#dc2626';
      body = (
        <>
          <Rect width={w} height={h} fill="#ffffff" stroke={c} strokeWidth={2.5} cornerRadius={12} {...highlight} />
          <Text width={w} height={h} align="center" verticalAlign="middle" text={el.text || (el.type === 'entry' ? 'Entry' : 'Exit')} fontSize={Math.min(22, h * 0.4)} fontStyle="bold" fill={c} listening={false} />
        </>
      );
      break;
    }
    case 'slotStrip':
    case 'slotGrid':
    case 'slot':
    case 'slotArc': {
      const cells = slotCells(el);
      body = (
        <>
          {el.type !== 'slotArc' && (
            <Rect width={w} height={h} stroke={selected ? '#0d9488' : '#64748b'} strokeWidth={selected ? 2.5 : 1.5} cornerRadius={4} fill="#ffffff" />
          )}
          {cells.map((cell) => {
            const key = slotKey(el, cell.index);
            return (
              <CellNode
                key={key}
                el={el}
                cell={cell}
                status={statusOf ? statusOf(key) : 'design'}
                subLabel={subLabelOf?.(key)}
                onClick={onCellClick ? () => onCellClick(key, cell.index) : undefined}
              />
            );
          })}
          {el.type === 'slotArc' && selected && (
            <Arc
              innerRadius={el.innerRadius || 0}
              outerRadius={el.outerRadius || 0}
              angle={Math.min(360, el.sweep || 180)}
              rotation={el.startAngle || 0}
              stroke="#0d9488"
              strokeWidth={2.5}
              listening={false}
            />
          )}
        </>
      );
      break;
    }
  }

  return (
    <Group ref={ref} id={el.id} x={el.x} y={el.y} rotation={el.rotation || 0} {...groupProps}>
      {body}
    </Group>
  );
});
