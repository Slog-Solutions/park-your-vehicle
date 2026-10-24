// Where each slot cell of a slot group sits, in the group's local
// coordinates (the group itself is positioned at el.x/el.y with el.rotation).
import type { LayoutElement, VehicleType } from './types';
import { isSlotElement } from './types';
import { groupCount } from './slotLabels';

export type Cell =
  | { index: number; kind: 'rect'; x: number; y: number; w: number; h: number }
  | {
      index: number;
      kind: 'arc';
      innerRadius: number;
      outerRadius: number;
      angle: number;
      rotation: number;
      labelX: number;
      labelY: number;
    };

export const stripIsHorizontal = (el: LayoutElement) => {
  const dir = el.slotGroup?.direction || 'auto';
  if (dir === 'horizontal') return true;
  if (dir === 'vertical') return false;
  return (el.w || 0) >= (el.h || 0);
};

export function slotCells(el: LayoutElement): Cell[] {
  const count = groupCount(el);
  if (!count || !el.slotGroup) return [];
  const reverse = !!el.slotGroup.reverse;
  const pos = (i: number) => (reverse ? count - 1 - i : i);
  const w = Math.max(1, el.w || 0);
  const h = Math.max(1, el.h || 0);

  switch (el.type) {
    case 'slot':
      return [{ index: 0, kind: 'rect', x: 0, y: 0, w, h }];
    case 'slotStrip': {
      const horizontal = stripIsHorizontal(el);
      const size = (horizontal ? w : h) / count;
      return Array.from({ length: count }, (_, i) =>
        horizontal
          ? { index: i, kind: 'rect' as const, x: pos(i) * size, y: 0, w: size, h }
          : { index: i, kind: 'rect' as const, x: 0, y: pos(i) * size, w, h: size }
      );
    }
    case 'slotGrid': {
      const rows = Math.max(1, Math.floor(el.slotGroup.rows || 1));
      const cols = Math.max(1, Math.floor(el.slotGroup.cols || 1));
      const cw = w / cols;
      const ch = h / rows;
      return Array.from({ length: count }, (_, i) => {
        const p = pos(i);
        return { index: i, kind: 'rect' as const, x: (p % cols) * cw, y: Math.floor(p / cols) * ch, w: cw, h: ch };
      });
    }
    case 'slotArc': {
      const inner = Math.max(0, el.innerRadius || 0);
      const outer = Math.max(inner + 1, el.outerRadius || inner + 1);
      const sweep = Math.min(360, Math.max(1, el.sweep || 180));
      const step = sweep / count;
      const start = el.startAngle || 0;
      return Array.from({ length: count }, (_, i) => {
        const rot = start + pos(i) * step;
        const mid = ((rot + step / 2) * Math.PI) / 180;
        const r = (inner + outer) / 2;
        return {
          index: i,
          kind: 'arc' as const,
          innerRadius: inner,
          outerRadius: outer,
          angle: step,
          rotation: rot,
          labelX: Math.cos(mid) * r,
          labelY: Math.sin(mid) * r,
        };
      });
    }
    default:
      return [];
  }
}

/** Axis-aligned bounds of an element (approximate for rotated shapes). */
export function elementBounds(el: LayoutElement) {
  let x1: number, y1: number, x2: number, y2: number;
  if (el.type === 'slotArc') {
    const r = el.outerRadius || 0;
    x1 = el.x - r; y1 = el.y - r; x2 = el.x + r; y2 = el.y + r;
  } else if (el.points && el.points.length >= 2) {
    const xs = el.points.filter((_, i) => i % 2 === 0);
    const ys = el.points.filter((_, i) => i % 2 === 1);
    x1 = el.x + Math.min(...xs); x2 = el.x + Math.max(...xs);
    y1 = el.y + Math.min(...ys); y2 = el.y + Math.max(...ys);
  } else {
    x1 = el.x; y1 = el.y; x2 = el.x + (el.w || 0); y2 = el.y + (el.h || 0);
  }
  if (el.rotation) {
    // Rotated box: use the circumscribed square around its centre.
    const cx = (x1 + x2) / 2, cy = (y1 + y2) / 2;
    const r = Math.hypot(x2 - x1, y2 - y1) / 2;
    return { x1: cx - r, y1: cy - r, x2: cx + r, y2: cy + r };
  }
  return { x1, y1, x2, y2 };
}

export function levelBounds(elements: LayoutElement[]) {
  if (!elements.length) return { x1: 0, y1: 0, x2: 800, y2: 500 };
  return elements.map(elementBounds).reduce((a, b) => ({
    x1: Math.min(a.x1, b.x1), y1: Math.min(a.y1, b.y1), x2: Math.max(a.x2, b.x2), y2: Math.max(a.y2, b.y2),
  }));
}

// Mirror of backend/utils/layoutGeometry.js's boundsOverlap — kept
// arithmetically identical so what looks fine in the designer is judged the
// same way when the server validates it on publish.
const EPS = 2;
const boundsOverlap = (a: ReturnType<typeof elementBounds>, b: ReturnType<typeof elementBounds>) =>
  a.x1 < b.x2 - EPS && b.x1 < a.x2 - EPS && a.y1 < b.y2 - EPS && b.y1 < a.y2 - EPS;

export interface OverlapConflict {
  aId: string;
  bId: string;
  aType: VehicleType;
  bType: VehicleType;
}

/**
 * Two different vehicle types can't physically share the same ground space.
 * Checked only within ONE level's elements — a different floor occupying the
 * same x/y is completely normal, so overlap is never checked across levels.
 */
export function findCrossTypeOverlaps(levelElements: LayoutElement[]): OverlapConflict[] {
  const groups = levelElements.filter(isSlotElement).map((el) => ({ el, bounds: elementBounds(el) }));
  const conflicts: OverlapConflict[] = [];
  for (let i = 0; i < groups.length; i++) {
    for (let j = i + 1; j < groups.length; j++) {
      const a = groups[i], b = groups[j];
      if (a.el.slotGroup!.vehicleType === b.el.slotGroup!.vehicleType) continue;
      if (boundsOverlap(a.bounds, b.bounds)) {
        conflicts.push({ aId: a.el.id, bId: b.el.id, aType: a.el.slotGroup!.vehicleType, bType: b.el.slotGroup!.vehicleType });
      }
    }
  }
  return conflicts;
}

/** Sensible slot count for a freshly drawn strip/arc (~45px per car). */
export const suggestCount = (length: number, vehicle: string) =>
  Math.max(1, Math.min(200, Math.round(length / (vehicle === 'twoWheeler' ? 28 : vehicle === 'heavyWheeler' ? 70 : 45))));
