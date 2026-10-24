// backend/utils/layoutGeometry.js
// Mirror of frontend src/components/parking-layout/geometry.ts's
// elementBounds() — kept arithmetically identical so a layout that looks
// non-overlapping in the designer is judged the same way when the server
// validates it on publish.
import { isSlotElement } from './slotLabels.js';

/** Axis-aligned bounding box of an element (approximate for rotated shapes). */
export function elementBounds(el) {
  let x1, y1, x2, y2;
  if (el.type === 'slotArc') {
    const r = Number(el.outerRadius) || 0;
    x1 = el.x - r; y1 = el.y - r; x2 = el.x + r; y2 = el.y + r;
  } else if (Array.isArray(el.points) && el.points.length >= 2) {
    const xs = el.points.filter((_, i) => i % 2 === 0);
    const ys = el.points.filter((_, i) => i % 2 === 1);
    x1 = el.x + Math.min(...xs); x2 = el.x + Math.max(...xs);
    y1 = el.y + Math.min(...ys); y2 = el.y + Math.max(...ys);
  } else {
    x1 = el.x; y1 = el.y; x2 = el.x + (Number(el.w) || 0); y2 = el.y + (Number(el.h) || 0);
  }
  if (el.rotation) {
    // Rotated box: use the circumscribed square around its centre (same
    // coarse approximation the frontend uses) — good enough to flag genuine
    // overlaps without needing true polygon intersection.
    const cx = (x1 + x2) / 2, cy = (y1 + y2) / 2;
    const r = Math.hypot(x2 - x1, y2 - y1) / 2;
    return { x1: cx - r, y1: cy - r, x2: cx + r, y2: cy + r };
  }
  return { x1, y1, x2, y2 };
}

// A couple of units of tolerance so lanes placed edge-to-edge (the normal
// way to lay out a real parking lot) aren't flagged as "overlapping".
const EPS = 2;
const boundsOverlap = (a, b) => a.x1 < b.x2 - EPS && b.x1 < a.x2 - EPS && a.y1 < b.y2 - EPS && b.y1 < a.y2 - EPS;

const groupDisplayName = (el) => {
  const g = el.slotGroup || {};
  if (g.customLabel && String(g.customLabel).trim()) return String(g.customLabel).trim();
  return g.prefix ? `Lane ${g.prefix}` : 'A slot group';
};

/**
 * Two different vehicle types can't physically occupy the same ground space.
 * Returns pairs of slot-group elements on this one level (overlap across
 * levels/floors is fine — that's normal multi-storey parking) whose drawn
 * area overlaps but whose vehicle type differs.
 */
export function findCrossTypeOverlaps(levelElements) {
  const groups = (levelElements || [])
    .filter(isSlotElement)
    .map((el) => ({ el, bounds: elementBounds(el) }));

  const conflicts = [];
  for (let i = 0; i < groups.length; i++) {
    for (let j = i + 1; j < groups.length; j++) {
      const a = groups[i], b = groups[j];
      if (a.el.slotGroup.vehicleType === b.el.slotGroup.vehicleType) continue;
      if (boundsOverlap(a.bounds, b.bounds)) {
        conflicts.push({
          aId: a.el.id,
          bId: b.el.id,
          aName: groupDisplayName(a.el),
          bName: groupDisplayName(b.el),
          aType: a.el.slotGroup.vehicleType,
          bType: b.el.slotGroup.vehicleType,
        });
      }
    }
  }
  return conflicts;
}
