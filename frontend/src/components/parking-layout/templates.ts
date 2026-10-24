// Ready-made starting layouts so nobody has to begin from a blank canvas.
import type { LayoutElement, SlotGroup, VehicleType } from './types';

export const newId = () =>
  (typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID().replace(/-/g, '').slice(0, 12)
    : Math.random().toString(36).slice(2, 14));

export const group = (prefix: string, count: number, vehicleType: VehicleType = 'fourWheeler', extra: Partial<SlotGroup> = {}): SlotGroup => ({
  prefix,
  start: 1,
  pad: 2,
  separator: '-',
  count,
  vehicleType,
  tags: [],
  disabled: [],
  direction: 'auto',
  reverse: false,
  ...extra,
});

const entry = (x: number, y: number): LayoutElement => ({ id: newId(), type: 'entry', x, y, w: 110, h: 56, text: 'Entry' });
const exit = (x: number, y: number): LayoutElement => ({ id: newId(), type: 'exit', x, y, w: 110, h: 56, text: 'Exit' });
const arrow = (x: number, y: number, points: number[]): LayoutElement => ({
  id: newId(), type: 'arrow', x, y, points, stroke: '#2563eb', strokeWidth: 3,
});
const strip = (x: number, y: number, w: number, h: number, g: SlotGroup): LayoutElement => ({
  id: newId(), type: 'slotStrip', x, y, w, h, slotGroup: g,
});

export interface Template {
  id: string;
  name: string;
  description: string;
  build: () => LayoutElement[];
}

export const TEMPLATES: Template[] = [
  {
    id: 'u-shape',
    name: 'U-shape',
    description: 'Entry → lane A → row C → lane B → Exit',
    build: () => [
      entry(40, 60),
      arrow(170, 88, [0, 0, 150, 0]),
      arrow(330, 88, [0, 0, 60, 0, 90, 30, 90, 110]),
      strip(260, 180, 90, 440, group('A', 10)),
      strip(380, 640, 330, 90, group('C', 6)),
      strip(740, 180, 90, 440, group('B', 10)),
      arrow(700, 160, [0, 0, 0, -50, 40, -72, 120, -72]),
      exit(840, 60),
    ],
  },
  {
    id: 'single-row',
    name: 'Single row',
    description: 'One straight row along a driveway',
    build: () => [
      entry(40, 60),
      { id: newId(), type: 'rect', x: 40, y: 140, w: 760, h: 90, fill: '#f1f5f9', stroke: '#94a3b8', text: '' },
      strip(40, 240, 760, 100, group('A', 15)),
      arrow(180, 185, [0, 0, 480, 0]),
      exit(690, 60),
    ],
  },
  {
    id: 'double-row',
    name: 'Double row',
    description: 'Two facing rows with an aisle in the middle',
    build: () => [
      entry(40, 30),
      strip(40, 120, 800, 100, group('A', 16)),
      { id: newId(), type: 'rect', x: 40, y: 220, w: 800, h: 110, fill: '#f1f5f9', stroke: '#94a3b8' },
      arrow(120, 275, [0, 0, 640, 0]),
      strip(40, 330, 800, 100, group('B', 16)),
      exit(730, 450),
    ],
  },
  {
    id: 'circular',
    name: 'Circular',
    description: 'Slots around a central island',
    build: () => [
      { id: newId(), type: 'ellipse', x: 330, y: 230, w: 240, h: 240, fill: '#dcfce7', stroke: '#16a34a', text: '' },
      {
        id: newId(), type: 'slotArc', x: 450, y: 350, innerRadius: 170, outerRadius: 250, startAngle: -90, sweep: 360,
        slotGroup: group('R', 24),
      },
      entry(80, 60),
      exit(720, 60),
    ],
  },
  {
    id: 'open-lot',
    name: 'Open lot (grid)',
    description: 'A rectangular lot with rows and columns',
    build: () => [
      entry(40, 40),
      { id: newId(), type: 'slotGrid', x: 40, y: 130, w: 640, h: 300, slotGroup: { ...group('P', 0), rows: 4, cols: 10 } },
      exit(570, 450),
    ],
  },
  {
    id: 'two-wheeler',
    name: 'Bike stand',
    description: 'Compact strips for two-wheelers',
    build: () => [
      strip(40, 80, 600, 70, group('M', 20, 'twoWheeler')),
      strip(40, 200, 600, 70, group('N', 20, 'twoWheeler')),
      entry(40, 300),
    ],
  },
];
