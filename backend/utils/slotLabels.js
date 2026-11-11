// backend/utils/slotLabels.js
// How slot labels are derived from a layout "slot group" element.
// The frontend mirrors this in src/components/parking-layout/slotLabels.ts —
// keep the two identical so the designer preview matches what is published.

export const SLOT_ELEMENT_TYPES = ['slotStrip', 'slotArc', 'slotGrid', 'slot'];
export const SLOT_VEHICLE_TYPES = ['twoWheeler', 'fourWheeler', 'heavyWheeler'];
export const MAX_SLOTS_PER_GROUP = 500;
export const MAX_SLOTS_PER_SPACE = 5000;

// Mirrors frontend src/components/parking-layout/types.ts's VEHICLE_LABEL —
// used only for problem/warning text, never persisted.
export const VEHICLE_LABEL = {
  twoWheeler: '2-Wheeler',
  fourWheeler: '4-Wheeler',
  heavyWheeler: 'Heavy',
};

export const isSlotElement = (el) => !!el && SLOT_ELEMENT_TYPES.includes(el.type) && !!el.slotGroup;

export const groupCount = (el) => {
  const g = el.slotGroup || {};
  if (el.type === 'slot') return 1;
  if (el.type === 'slotGrid') {
    return Math.max(0, Math.floor(Number(g.rows) || 0)) * Math.max(0, Math.floor(Number(g.cols) || 0));
  }
  return Math.max(0, Math.floor(Number(g.count) || 0));
};

export const slotLabel = (group, index) => {
  if (group?.customLabel && String(group.customLabel).trim()) return String(group.customLabel).trim();
  const n = (Number.isFinite(Number(group?.start)) ? Number(group.start) : 1) + index;
  const pad = Math.min(4, Math.max(0, Number.isFinite(Number(group?.pad)) ? Number(group.pad) : 2));
  const num = String(n).padStart(pad, '0');
  const prefix = String(group?.prefix ?? '').trim();
  const sep = group?.separator ?? '-';
  return prefix ? `${prefix}${sep}${num}` : num;
};
