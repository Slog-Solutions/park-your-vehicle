// Shared types for the parking layout designer, slot map and slot picker.
// The layout JSON is platform-independent (plain numbers/strings) so a
// future mobile renderer can draw the same data.

export type VehicleType = 'twoWheeler' | 'fourWheeler' | 'heavyWheeler';
export type SlotMode = 'none' | 'manual' | 'auto';

export type ShapeType =
  | 'rect' | 'ellipse' | 'polygon' | 'curve' | 'line' | 'arrow' | 'text' | 'entry' | 'exit';
export type SlotElementType = 'slotStrip' | 'slotArc' | 'slotGrid' | 'slot';
export type ElementType = ShapeType | SlotElementType;

export interface SlotGroup {
  prefix: string;
  start: number;
  pad: number;
  separator: string;
  count?: number; // slotStrip / slotArc
  rows?: number; // slotGrid
  cols?: number; // slotGrid
  vehicleType: VehicleType;
  tags: string[];
  disabled: number[]; // indexes left out of the layout
  direction?: 'auto' | 'horizontal' | 'vertical'; // slotStrip split direction
  reverse?: boolean; // number from the other end
  customLabel?: string; // single slot only
}

export interface LayoutElement {
  id: string;
  type: ElementType;
  x: number;
  y: number;
  rotation?: number;
  // box-like shapes
  w?: number;
  h?: number;
  // point shapes (relative to x,y)
  points?: number[];
  // arc
  innerRadius?: number;
  outerRadius?: number;
  startAngle?: number; // degrees, clockwise from +x
  sweep?: number; // degrees
  // style
  stroke?: string;
  fill?: string;
  strokeWidth?: number;
  dashed?: boolean;
  // text
  text?: string;
  fontSize?: number;
  // slots
  slotGroup?: SlotGroup;
  // vehicle-type ownership for non-slot elements (entry, exit, arrows, etc.)
  // when set, the element is only visible when that type's filter is active
  ownerType?: VehicleType;
}

export interface Level {
  id: string;
  name: string;
  order: number;
  canvas: { width: number; height: number };
  elements: LayoutElement[];
}

export interface PublishedSlot {
  id: string;
  key: string;
  levelId: string;
  levelName: string;
  groupId: string;
  index: number;
  label: string;
  code: string;
  vehicleType: VehicleType;
  tags: string[];
}

/** Status used to colour a slot cell. */
export type SlotVisualStatus =
  | 'free' | 'taken' | 'other' | 'selected' // buyer
  | 'occupied' | 'booked' | 'arriving' | 'overdue' | 'blocked' // control panel
  | 'design'; // designer (coloured by vehicle type)

export const SLOT_ELEMENT_TYPES: SlotElementType[] = ['slotStrip', 'slotArc', 'slotGrid', 'slot'];
export const isSlotElement = (el: LayoutElement) =>
  (SLOT_ELEMENT_TYPES as string[]).includes(el.type) && !!el.slotGroup;

export const VEHICLE_LABEL: Record<VehicleType, string> = {
  twoWheeler: '2-Wheeler',
  fourWheeler: '4-Wheeler',
  heavyWheeler: 'Heavy',
};

export const SLOT_TAGS = [
  { id: 'ev', label: 'EV charging' },
  { id: 'accessible', label: 'Accessible' },
  { id: 'covered', label: 'Covered' },
  { id: 'vip', label: 'VIP' },
];
