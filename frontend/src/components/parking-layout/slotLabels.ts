// Mirror of backend/utils/slotLabels.js — keep identical so the designer
// preview shows exactly the codes that publishing will create.
import type { LayoutElement, SlotGroup } from './types';

export const MAX_SLOTS_PER_GROUP = 500;

export const groupCount = (el: LayoutElement): number => {
  const g = el.slotGroup;
  if (!g) return 0;
  if (el.type === 'slot') return 1;
  if (el.type === 'slotGrid') {
    return Math.max(0, Math.floor(Number(g.rows) || 0)) * Math.max(0, Math.floor(Number(g.cols) || 0));
  }
  return Math.max(0, Math.floor(Number(g.count) || 0));
};

export const slotLabel = (group: Partial<SlotGroup> | undefined, index: number): string => {
  if (group?.customLabel && String(group.customLabel).trim()) return String(group.customLabel).trim();
  const n = (Number.isFinite(Number(group?.start)) ? Number(group!.start) : 1) + index;
  const pad = Math.min(4, Math.max(0, Number.isFinite(Number(group?.pad)) ? Number(group!.pad) : 2));
  const num = String(n).padStart(pad, '0');
  const prefix = String(group?.prefix ?? '').trim();
  const sep = group?.separator ?? '-';
  return prefix ? `${prefix}${sep}${num}` : num;
};

export const slotKey = (el: LayoutElement, index: number) => `${el.id}:${index}`;
