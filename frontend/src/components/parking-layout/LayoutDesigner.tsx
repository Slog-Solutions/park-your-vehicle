// Free-form 2D parking layout designer (Excalidraw-style) built on react-konva.
// Draw any structure, drop slot strips / curved slots / grids along lanes,
// organise by level (L1, L2, …), autosave a draft and publish.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type Konva from 'konva';
import { Layer, Rect, Stage, Transformer } from 'react-konva';
import { toast } from 'react-toastify';
import {
  ArrowRight, Circle, Hand, LayoutTemplate, Loader2, LogIn, LogOut, Maximize2, Minus, MousePointer2,
  PenLine, Plus, Redo2, Rows3, Spline, Square, Triangle, Type, Undo2, Grid3x3, RectangleHorizontal,
  Rainbow, Pentagon, Magnet, Upload, X, Copy, Trash2, Pencil,
} from 'lucide-react';
import type { LayoutElement, Level, SlotMode, VehicleType } from './types';
import CapacityBar, { type Counts, type RegisteredCapacity } from './CapacityBar';
import { VEHICLE_LABEL } from './types';
import { isSlotElement } from './types';
import { ElementNode, VEHICLE_COLORS } from './Shapes';
import { findCrossTypeOverlaps, levelBounds, suggestCount } from './geometry';
import { group as makeGroup, newId, type Template } from './templates';
import PropertiesPanel, { levelTotals } from './designer/PropertiesPanel';
import PublishModal from './designer/PublishModal';
import TemplatesModal from './designer/TemplatesModal';
import { errMsg, layoutService } from '../../services/layout.service';

type Tool =
  | 'select' | 'hand' | 'rect' | 'ellipse' | 'triangle' | 'polygon' | 'curve' | 'line' | 'arrow'
  | 'text' | 'entry' | 'exit' | 'slotStrip' | 'slotArc' | 'slotGrid' | 'slot';

const DRAW_TOOLS: { id: Tool; icon: any; label: string; key?: string }[] = [
  { id: 'select', icon: MousePointer2, label: 'Select & move', key: 'v' },
  { id: 'hand', icon: Hand, label: 'Pan the canvas', key: 'h' },
  { id: 'rect', icon: Square, label: 'Rectangle', key: 'r' },
  { id: 'ellipse', icon: Circle, label: 'Circle / ellipse', key: 'o' },
  { id: 'triangle', icon: Triangle, label: 'Triangle' },
  { id: 'polygon', icon: Pentagon, label: 'Any shape (click points, double-click to finish)', key: 'p' },
  { id: 'curve', icon: Spline, label: 'Curve (click points, double-click to finish)', key: 'c' },
  { id: 'line', icon: PenLine, label: 'Line', key: 'l' },
  { id: 'arrow', icon: ArrowRight, label: 'Direction arrow', key: 'a' },
  { id: 'text', icon: Type, label: 'Text', key: 't' },
  { id: 'entry', icon: LogIn, label: 'Entry' },
  { id: 'exit', icon: LogOut, label: 'Exit' },
];
const SLOT_TOOLS: { id: Tool; icon: any; label: string; key?: string }[] = [
  { id: 'slotStrip', icon: Rows3, label: 'Slot strip — a straight lane of slots', key: 's' },
  { id: 'slotArc', icon: Rainbow, label: 'Curved slots — drag from the centre outwards' },
  { id: 'slotGrid', icon: Grid3x3, label: 'Slot grid — rows × columns', key: 'g' },
  { id: 'slot', icon: RectangleHorizontal, label: 'Single slot' },
];

const BOX_TOOLS: Tool[] = ['rect', 'ellipse', 'triangle', 'slotStrip', 'slotGrid', 'slot', 'entry', 'exit'];
const POINT_TOOLS: Tool[] = ['polygon', 'curve'];
const HISTORY_LIMIT = 100;
const DEFAULT_ANCHORS = ['top-left', 'top-center', 'top-right', 'middle-right', 'middle-left', 'bottom-left', 'bottom-center', 'bottom-right'];
const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v));

interface Props {
  spaceId: string;
  spaceTitle?: string;
}

export default function LayoutDesigner({ spaceId, spaceTitle }: Props) {
  // ── Data ──
  const [levels, setLevels] = useState<Level[]>([]);
  const [activeLevelId, setActiveLevelId] = useState<string>('');
  const [slotMode, setSlotMode] = useState<SlotMode>('none');
  const [publishedAt, setPublishedAt] = useState<string | null>(null);
  const [capacity, setCapacity] = useState<RegisteredCapacity | null>(null);
  const [typeFilter, setTypeFilter] = useState<VehicleType | null>(null);
  // Per-type "finish one, save it, move on" checkpoint — purely a guided UI
  // affordance; it triggers the same draft save, scoped in the UI to one
  // vehicle type at a time so sellers/operators aren't juggling the whole
  // layout's unsaved state while working through 2-wheeler, then 4-wheeler,
  // then heavy, one at a time.
  const [savedTypeCounts, setSavedTypeCounts] = useState<Partial<Record<VehicleType, number>>>({});
  const [savingType, setSavingType] = useState<VehicleType | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [saveState, setSaveState] = useState<'saved' | 'saving' | 'unsaved' | 'error'>('saved');
  const past = useRef<Level[][]>([]);
  const future = useRef<Level[][]>([]);
  const [, forceRender] = useState(0);

  // ── UI ──
  const [tool, setTool] = useState<Tool>('select');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [view, setView] = useState({ scale: 1, x: 40, y: 40 });
  const [snap, setSnap] = useState(true);
  const [spaceDown, setSpaceDown] = useState(false);
  const [drawing, setDrawing] = useState<LayoutElement | null>(null);
  const drawStart = useRef<{ x: number; y: number } | null>(null);
  const [marquee, setMarquee] = useState<{ x1: number; y1: number; x2: number; y2: number } | null>(null);
  const [renamingLevel, setRenamingLevel] = useState<string | null>(null);
  const [showTemplates, setShowTemplates] = useState(false);
  const [showPublish, setShowPublish] = useState(false);
  const clipboard = useRef<LayoutElement[]>([]);
  const dragStartPos = useRef<Record<string, { x: number; y: number }>>({});

  const stageRef = useRef<Konva.Stage>(null);
  const trRef = useRef<Konva.Transformer>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 800, h: 560 });

  const level = levels.find((l) => l.id === activeLevelId) || levels[0];
  const elements = level?.elements || [];
  const selected = useMemo(() => elements.filter((e) => selectedIds.includes(e.id)), [elements, selectedIds]);
  const overlaps = useMemo(() => findCrossTypeOverlaps(elements), [elements]);

  // ── Load ──
  useEffect(() => {
    let alive = true;
    setLoading(true);
    layoutService
      .getDraft(spaceId)
      .then((d) => {
        if (!alive) return;
        const lv = d.levels.map((l, i) => {
          const slotTypes = l.elements.filter(isSlotElement).map((e) => e.slotGroup!.vehicleType);
          const defaultOwner: VehicleType = slotTypes[0] || 'twoWheeler';
          const migrated = l.elements.map((el) => {
            if (!isSlotElement(el) && !el.ownerType && (el.type === 'entry' || el.type === 'exit' || el.type === 'arrow')) {
              return { ...el, ownerType: defaultOwner };
            }
            return el;
          });
          return { ...l, order: i, elements: migrated };
        });
        setLevels(lv);
        setActiveLevelId(lv[0]?.id || '');
        setSlotMode(d.slotMode);
        setCapacity(d.capacity || null);
        setPublishedAt(d.publishedAt);
        past.current = [];
        future.current = [];
        setSaveState('saved');
        setLoadError('');
      })
      .catch((e) => alive && setLoadError(errMsg(e, 'Could not load the layout')))
      .finally(() => alive && setLoading(false));
    return () => { alive = false; };
  }, [spaceId]);

  // ── Resize ──
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, [loading]);

  // ── History + autosave ──
  const levelsRef = useRef(levels);
  levelsRef.current = levels;

  const commit = useCallback((next: Level[]) => {
    past.current.push(clone(levelsRef.current));
    if (past.current.length > HISTORY_LIMIT) past.current.shift();
    future.current = [];
    levelsRef.current = next;
    setLevels(next);
    setSaveState('unsaved');
  }, []);

  const updateLevel = useCallback(
    (fn: (els: LayoutElement[]) => LayoutElement[]) => {
      commit(levels.map((l) => (l.id === level?.id ? { ...l, elements: fn(l.elements) } : l)));
    },
    [levels, level?.id, commit]
  );

  const undo = () => {
    const prev = past.current.pop();
    if (!prev) return;
    future.current.push(clone(levels));
    setLevels(prev);
    setSaveState('unsaved');
    setSelectedIds([]);
    forceRender((n) => n + 1);
  };
  const redo = () => {
    const next = future.current.pop();
    if (!next) return;
    past.current.push(clone(levels));
    setLevels(next);
    setSaveState('unsaved');
    setSelectedIds([]);
    forceRender((n) => n + 1);
  };

  const save = useCallback(async () => {
    setSaveState('saving');
    try {
      await layoutService.saveDraft(spaceId, levelsRef.current.map((l, i) => ({ ...l, order: i })));
      setSaveState('saved');
    } catch (e) {
      setSaveState('error');
      throw e;
    }
  }, [spaceId]);

  useEffect(() => {
    if (saveState !== 'unsaved') return;
    const t = setTimeout(() => { save().catch(() => toast.error('Autosave failed — check your connection')); }, 1200);
    return () => clearTimeout(t);
  }, [levels, saveState, save]);

  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (saveState === 'unsaved' || saveState === 'saving') { e.preventDefault(); e.returnValue = ''; }
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [saveState]);

  // ── Transformer follows selection ──
  const onlyArcsSelected = selected.length > 0 && selected.every((el) => el.type === 'slotArc');

  useEffect(() => {
    const tr = trRef.current;
    const stage = stageRef.current;
    if (!tr || !stage) return;
    const nodes = selectedIds.map((id) => stage.findOne(`#${id}`)).filter(Boolean) as Konva.Node[];
    tr.nodes(tool === 'select' ? nodes : []);
    // Curved slots don't have a meaningful resize (their size comes from
    // inner/outer radius, edited in the panel) — show only the rotate handle.
    tr.enabledAnchors(onlyArcsSelected ? [] : DEFAULT_ANCHORS);
    tr.getLayer()?.batchDraw();
  }, [selectedIds, elements, tool, onlyArcsSelected]);

  // ── Helpers ──
  const snapV = (v: number) => (snap ? Math.round(v / 10) * 10 : Math.round(v));
  const pointer = () => {
    const p = stageRef.current?.getRelativePointerPosition();
    return p ? { x: p.x, y: p.y } : { x: 0, y: 0 };
  };
  const nextPrefix = () => {
    const used = new Set(levels.flatMap((l) => l.elements).filter(isSlotElement).map((e) => e.slotGroup!.prefix));
    for (let i = 0; i < 26; i++) { const c = String.fromCharCode(65 + i); if (!used.has(c)) return c; }
    return 'Z';
  };

  const addElements = (els: LayoutElement[]) => {
    updateLevel((cur) => [...cur, ...els]);
    setSelectedIds(els.map((e) => e.id));
  };

  const updateElement = (id: string, patch: Partial<LayoutElement>) =>
    updateLevel((cur) => cur.map((e) => (e.id === id ? { ...e, ...patch } : e)));

  const deleteSelected = () => {
    if (!selectedIds.length) return;
    updateLevel((cur) => cur.filter((e) => !selectedIds.includes(e.id)));
    setSelectedIds([]);
  };

  const duplicate = (src = selected) => {
    if (!src.length) return;
    const copies = src.map((e) => ({ ...clone(e), id: newId(), x: e.x + 30, y: e.y + 30, ownerType: e.ownerType || typeFilter || undefined }));
    copies.forEach((c) => { if (c.slotGroup && c.type !== 'slot') c.slotGroup.prefix = nextPrefix(); });
    addElements(copies);
  };

  const order = (dir: 'front' | 'back') =>
    updateLevel((cur) => {
      const sel = cur.filter((e) => selectedIds.includes(e.id));
      const rest = cur.filter((e) => !selectedIds.includes(e.id));
      return dir === 'front' ? [...rest, ...sel] : [...sel, ...rest];
    });

  const fit = useCallback(() => {
    if (!level) return;
    const b = levelBounds(level.elements);
    const pad = 50;
    const s = Math.min((size.w - pad * 2) / Math.max(1, b.x2 - b.x1), (size.h - pad * 2) / Math.max(1, b.y2 - b.y1), 1.5);
    const scale = level.elements.length ? Math.max(0.1, s) : 1;
    setView({ scale, x: pad - b.x1 * scale, y: pad - b.y1 * scale });
  }, [level, size.w, size.h]);

  const zoomAt = (factor: number, center?: { x: number; y: number }) =>
    setView((v) => {
      const scale = Math.min(5, Math.max(0.1, v.scale * factor));
      const c = center || { x: size.w / 2, y: size.h / 2 };
      return { scale, x: c.x - ((c.x - v.x) / v.scale) * scale, y: c.y - ((c.y - v.y) / v.scale) * scale };
    });

  // ── Keyboard ──
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;
      const mod = e.ctrlKey || e.metaKey;
      if (e.code === 'Space' && e.type === 'keydown') { setSpaceDown(true); e.preventDefault(); return; }
      if (e.type !== 'keydown') return;
      if (mod && e.key.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); return; }
      if (mod && e.key.toLowerCase() === 'y') { e.preventDefault(); redo(); return; }
      if (mod && e.key.toLowerCase() === 'd') { e.preventDefault(); duplicate(); return; }
      if (mod && e.key.toLowerCase() === 'c') { clipboard.current = clone(selected); return; }
      if (mod && e.key.toLowerCase() === 'v') { if (clipboard.current.length) duplicate(clipboard.current); return; }
      if (mod && e.key.toLowerCase() === 'a') { e.preventDefault(); setSelectedIds(elements.filter((x) => !hiddenByFilter(x)).map((x) => x.id)); return; }
      if (e.key === 'Delete' || e.key === 'Backspace') { deleteSelected(); return; }
      if (e.key === 'Escape') { setDrawing(null); drawStart.current = null; setSelectedIds([]); setTool('select'); return; }
      if (e.key === 'Enter' && drawing && POINT_TOOLS.includes(tool)) { finishPoints(); return; }
      if (e.key.startsWith('Arrow') && selectedIds.length) {
        e.preventDefault();
        const d = e.shiftKey ? 10 : 1;
        const dx = e.key === 'ArrowLeft' ? -d : e.key === 'ArrowRight' ? d : 0;
        const dy = e.key === 'ArrowUp' ? -d : e.key === 'ArrowDown' ? d : 0;
        updateLevel((cur) => cur.map((x) => (selectedIds.includes(x.id) ? { ...x, x: x.x + dx, y: x.y + dy } : x)));
        return;
      }
      if (!mod) {
        const t2 = [...DRAW_TOOLS, ...SLOT_TOOLS].find((x) => x.key === e.key.toLowerCase());
        if (t2) setTool(t2.id);
      }
    };
    const onUp = (e: KeyboardEvent) => { if (e.code === 'Space') setSpaceDown(false); };
    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup', onUp);
    return () => { window.removeEventListener('keydown', onKey); window.removeEventListener('keyup', onUp); };
  });

  // ── Drawing ──
  const panning = tool === 'hand' || spaceDown;

  const startDraw = (p: { x: number; y: number }) => {
    const x = snapV(p.x), y = snapV(p.y);
    drawStart.current = { x, y };
    const ownerType = typeFilter || undefined;
    const base = { id: newId(), x, y, ownerType };
    switch (tool) {
      case 'rect': setDrawing({ ...base, type: 'rect', w: 1, h: 1, stroke: '#334155', fill: 'transparent', ownerType }); break;
      case 'ellipse': setDrawing({ ...base, type: 'ellipse', w: 1, h: 1, stroke: '#334155', fill: 'transparent', ownerType }); break;
      case 'triangle': setDrawing({ ...base, type: 'polygon', points: [0, 0, 0, 0, 0, 0], stroke: '#334155', fill: 'transparent', ownerType }); break;
      case 'line': setDrawing({ ...base, type: 'line', points: [0, 0, 0, 0], stroke: '#334155', ownerType }); break;
      case 'arrow': setDrawing({ ...base, type: 'arrow', points: [0, 0, 0, 0], stroke: typeFilter ? VEHICLE_COLORS[typeFilter].stroke : '#2563eb', strokeWidth: 3, ownerType }); break;
      case 'entry': case 'exit': setDrawing({ ...base, type: tool, w: 1, h: 1, text: tool === 'entry' ? 'Entry' : 'Exit', ownerType }); break;
      case 'slotStrip': setDrawing({ ...base, type: 'slotStrip', w: 1, h: 1, slotGroup: makeGroup(nextPrefix(), 1, typeFilter || 'fourWheeler') }); break;
      case 'slotGrid': setDrawing({ ...base, type: 'slotGrid', w: 1, h: 1, slotGroup: { ...makeGroup(nextPrefix(), 0, typeFilter || 'fourWheeler'), rows: 2, cols: 4 } }); break;
      case 'slot': setDrawing({ ...base, type: 'slot', w: 1, h: 1, slotGroup: makeGroup(nextPrefix(), 1, typeFilter || 'fourWheeler') }); break;
      case 'slotArc': setDrawing({ ...base, type: 'slotArc', innerRadius: 1, outerRadius: 2, startAngle: 180, sweep: 180, slotGroup: makeGroup(nextPrefix(), 1, typeFilter || 'fourWheeler') }); break;
    }
  };

  const moveDraw = (p: { x: number; y: number }) => {
    if (!drawing || !drawStart.current) return;
    const s = drawStart.current;
    const x = snapV(p.x), y = snapV(p.y);
    const dx = x - s.x, dy = y - s.y;
    if (BOX_TOOLS.includes(tool)) {
      const nx = Math.min(s.x, x), ny = Math.min(s.y, y), w = Math.abs(dx), h = Math.abs(dy);
      if (tool === 'triangle') {
        setDrawing({ ...drawing, x: nx, y: ny, points: [w / 2, 0, w, h, 0, h] });
      } else {
        const next: LayoutElement = { ...drawing, x: nx, y: ny, w, h };
        if (tool === 'slotStrip' && next.slotGroup) {
          next.slotGroup = { ...next.slotGroup, count: suggestCount(Math.max(w, h), next.slotGroup.vehicleType) };
        }
        if (tool === 'slotGrid' && next.slotGroup) {
          next.slotGroup = { ...next.slotGroup, cols: Math.max(1, Math.round(w / 45)), rows: Math.max(1, Math.round(h / 90)) };
        }
        setDrawing(next);
      }
    } else if (tool === 'line' || tool === 'arrow') {
      setDrawing({ ...drawing, points: [0, 0, dx, dy] });
    } else if (tool === 'slotArc') {
      const r = Math.max(30, Math.hypot(dx, dy));
      const sweep = drawing.sweep || 180;
      setDrawing({
        ...drawing,
        outerRadius: Math.round(r),
        innerRadius: Math.round(r * 0.6),
        slotGroup: { ...drawing.slotGroup!, count: suggestCount((Math.PI * r * sweep) / 180, drawing.slotGroup!.vehicleType) },
      });
    }
  };

  const endDraw = () => {
    if (!drawing) return;
    let el = drawing;
    const tiny = (el.w ?? 99) < 8 || (el.h ?? 99) < 8;
    // A plain click creates a sensible default size.
    if (BOX_TOOLS.includes(tool) && tool !== 'triangle' && tiny) {
      const defaults: Record<string, [number, number]> = {
        rect: [160, 100], ellipse: [140, 140], entry: [110, 56], exit: [110, 56],
        slotStrip: [450, 90], slotGrid: [360, 180], slot: [50, 90],
      };
      const [w, h] = defaults[tool] || [120, 80];
      el = { ...el, w, h };
      if (tool === 'slotStrip') el.slotGroup = { ...el.slotGroup!, count: 10 };
      if (tool === 'slotGrid') el.slotGroup = { ...el.slotGroup!, rows: 2, cols: 8 };
    }
    if (tool === 'triangle' && (el.points?.[2] || 0) < 8) el = { ...el, points: [70, 0, 140, 120, 0, 120] };
    if ((tool === 'line' || tool === 'arrow') && Math.hypot(el.points![2], el.points![3]) < 8) el = { ...el, points: [0, 0, 160, 0] };
    if (tool === 'slotArc' && (el.outerRadius || 0) < 30) {
      el = { ...el, outerRadius: 220, innerRadius: 140, slotGroup: { ...el.slotGroup!, count: 12 } };
    }
    setDrawing(null);
    drawStart.current = null;
    addElements([el]);
    setTool('select');
  };

  const addPoint = (p: { x: number; y: number }) => {
    const x = snapV(p.x), y = snapV(p.y);
    if (!drawing) {
      setDrawing({ id: newId(), type: tool === 'curve' ? 'curve' : 'polygon', x, y, points: [0, 0, 0, 0], stroke: '#334155', fill: 'transparent', ownerType: typeFilter || undefined });
      return;
    }
    const pts = drawing.points!.slice(0, -2);
    setDrawing({ ...drawing, points: [...pts, x - drawing.x, y - drawing.y, x - drawing.x, y - drawing.y] });
  };

  const finishPoints = () => {
    if (!drawing) return;
    const pts = drawing.points!.slice(0, -2); // drop the rubber-band point
    setDrawing(null);
    if (pts.length < 4) return;
    addElements([{ ...drawing, points: pts }]);
    setTool('select');
  };

  // ── Stage events ──
  const onMouseDown = (e: Konva.KonvaEventObject<MouseEvent | TouchEvent>) => {
    if (panning) return;
    const onEmpty = e.target === e.target.getStage() || e.target.name() === 'bg';
    const p = pointer();
    if (POINT_TOOLS.includes(tool)) { addPoint(p); return; }
    if (tool === 'text') {
      addElements([{ id: newId(), type: 'text', x: snapV(p.x), y: snapV(p.y), text: 'Label', fontSize: 24, stroke: '#0f172a', ownerType: typeFilter || undefined }]);
      setTool('select');
      return;
    }
    if (tool !== 'select') { startDraw(p); return; }
    if (onEmpty) {
      setSelectedIds([]);
      setMarquee({ x1: p.x, y1: p.y, x2: p.x, y2: p.y });
    }
  };

  const onMouseMove = () => {
    const p = pointer();
    if (drawing && POINT_TOOLS.includes(tool)) {
      const pts = drawing.points!.slice(0, -2);
      setDrawing({ ...drawing, points: [...pts, snapV(p.x) - drawing.x, snapV(p.y) - drawing.y] });
      return;
    }
    if (drawing) { moveDraw(p); return; }
    if (marquee) setMarquee({ ...marquee, x2: p.x, y2: p.y });
  };

  const onMouseUp = () => {
    if (drawing && !POINT_TOOLS.includes(tool)) { endDraw(); return; }
    if (marquee) {
      const x1 = Math.min(marquee.x1, marquee.x2), x2 = Math.max(marquee.x1, marquee.x2);
      const y1 = Math.min(marquee.y1, marquee.y2), y2 = Math.max(marquee.y1, marquee.y2);
      if (x2 - x1 > 4 || y2 - y1 > 4) {
        const stage = stageRef.current!;
        const hits = elements.filter((el) => {
          if (hiddenByFilter(el)) return false;
          const node = stage.findOne(`#${el.id}`);
          if (!node) return false;
          const r = node.getClientRect({ relativeTo: stage });
          return r.x >= x1 && r.y >= y1 && r.x + r.width <= x2 && r.y + r.height <= y2;
        });
        setSelectedIds(hits.map((h) => h.id));
      }
      setMarquee(null);
    }
  };

  // ── Element events ──
  const elementProps = (el: LayoutElement) => ({
    draggable: tool === 'select' && !panning,
    listening: tool === 'select' && !panning,
    onMouseDown: (e: Konva.KonvaEventObject<MouseEvent>) => {
      e.cancelBubble = true;
      if (e.evt.shiftKey) {
        setSelectedIds((ids) => (ids.includes(el.id) ? ids.filter((i) => i !== el.id) : [...ids, el.id]));
      } else if (!selectedIds.includes(el.id)) {
        setSelectedIds([el.id]);
      }
    },
    onTap: () => setSelectedIds([el.id]),
    onDragStart: () => {
      const ids = selectedIds.includes(el.id) ? selectedIds : [el.id];
      dragStartPos.current = Object.fromEntries(elements.filter((x) => ids.includes(x.id)).map((x) => [x.id, { x: x.x, y: x.y }]));
    },
    onDragMove: (e: Konva.KonvaEventObject<DragEvent>) => {
      const start = dragStartPos.current[el.id];
      if (!start) return;
      const dx = e.target.x() - start.x, dy = e.target.y() - start.y;
      const stage = stageRef.current!;
      Object.entries(dragStartPos.current).forEach(([id, s]) => {
        if (id !== el.id) stage.findOne(`#${id}`)?.position({ x: s.x + dx, y: s.y + dy });
      });
    },
    onDragEnd: (e: Konva.KonvaEventObject<DragEvent>) => {
      const start = dragStartPos.current[el.id];
      if (!start) return;
      const dx = snapV(e.target.x()) - start.x, dy = snapV(e.target.y()) - start.y;
      const moved = dragStartPos.current;
      dragStartPos.current = {};
      updateLevel((cur) =>
        cur.map((x) => {
          if (!moved[x.id]) return x;
          const updated = { ...x, x: moved[x.id].x + dx, y: moved[x.id].y + dy };
          if (!isSlotElement(updated) && !updated.ownerType && typeFilter) {
            updated.ownerType = typeFilter;
          }
          return updated;
        })
      );
    },
  });

  const onTransformEnd = () => {
    const tr = trRef.current;
    if (!tr) return;
    const patches = new Map<string, Partial<LayoutElement>>();
    tr.nodes().forEach((node) => {
      const el = elements.find((x) => x.id === node.id());
      if (!el) return;
      const sx = node.scaleX(), sy = node.scaleY();
      node.scale({ x: 1, y: 1 });
      const patch: Partial<LayoutElement> = { x: Math.round(node.x()), y: Math.round(node.y()), rotation: Math.round(node.rotation()) };
      if (!isSlotElement(el) && !el.ownerType && typeFilter) {
        patch.ownerType = typeFilter;
      }
      if (el.type === 'slotArc') { /* rotation + position only — size comes from inner/outer radius in the panel */ }
      else if (el.points) patch.points = el.points.map((v, i) => Math.round(v * (i % 2 === 0 ? sx : sy)));
      else if (el.type === 'text') { patch.fontSize = Math.max(8, Math.round((el.fontSize || 22) * sy)); }
      else { patch.w = Math.max(10, Math.round((el.w || 0) * sx)); patch.h = Math.max(10, Math.round((el.h || 0) * sy)); }
      patches.set(el.id, patch);
    });
    updateLevel((cur) => cur.map((x) => (patches.has(x.id) ? { ...x, ...patches.get(x.id) } : x)));
  };

  // ── Levels ──
  const addLevel = () => {
    const n = levels.length + 1;
    let name = `L${n}`;
    while (levels.some((l) => l.name.toUpperCase() === name)) name = `L${parseInt(name.slice(1), 10) + 1}`;
    const lvl: Level = { id: newId(), name, order: levels.length, canvas: { width: 1600, height: 1000 }, elements: [] };
    commit([...levels, lvl]);
    setActiveLevelId(lvl.id);
    setSelectedIds([]);
  };
  const duplicateLevel = () => {
    if (!level) return;
    const name = `${level.name}-copy`.slice(0, 20);
    const copy: Level = {
      ...clone(level),
      id: newId(),
      name,
      order: levels.length,
      elements: level.elements.map((e) => ({ ...clone(e), id: newId() })),
    };
    commit([...levels, copy]);
    setActiveLevelId(copy.id);
    toast.info(`Duplicated as ${name} — rename it (slot codes include the level name)`);
  };
  const deleteLevel = () => {
    if (!level || levels.length < 2) return;
    const slots = levelTotals(level);
    const n = slots.twoWheeler + slots.fourWheeler + slots.heavyWheeler;
    if (!window.confirm(`Delete level ${level.name}${n ? ` and its ${n} slots` : ''}?`)) return;
    const rest = levels.filter((l) => l.id !== level.id);
    commit(rest);
    setActiveLevelId(rest[0].id);
  };
  const renameLevel = (id: string, name: string) => {
    const clean = name.trim().slice(0, 20);
    setRenamingLevel(null);
    if (!clean || levels.some((l) => l.id !== id && l.name.toUpperCase() === clean.toUpperCase())) {
      if (clean) toast.error('Another level already has that name');
      return;
    }
    commit(levels.map((l) => (l.id === id ? { ...l, name: clean } : l)));
  };

  const applyTemplate = (t: Template) => {
    if (elements.length && !window.confirm(`Replace everything on ${level?.name} with the "${t.name}" template?`)) return;
    const els = t.build();
    commit(levels.map((l) => (l.id === level?.id ? { ...l, elements: els } : l)));
    setShowTemplates(false);
    setSelectedIds([]);
    setTimeout(fit, 50);
  };

  useEffect(() => { if (!loading) setTimeout(fit, 50); }, [loading, activeLevelId]); // eslint-disable-line react-hooks/exhaustive-deps

  const toolBtn = (t: { id: Tool; icon: any; label: string; key?: string }) => {
    const Icon = t.icon;
    return (
      <button key={t.id} onClick={() => { setTool(t.id); setDrawing(null); }} title={`${t.label}${t.key ? ` (${t.key.toUpperCase()})` : ''}`} aria-label={t.label}
        className={`h-10 w-10 flex items-center justify-center rounded-lg transition-colors ${tool === t.id ? 'bg-teal-600 text-white' : 'text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800'}`}>
        <Icon className="h-5 w-5" />
      </button>
    );
  };

  const saveType = async (t: VehicleType, count: number) => {
    setSavingType(t);
    try {
      await save();
      setSavedTypeCounts((prev) => ({ ...prev, [t]: count }));
      toast.success(`${VEHICLE_LABEL[t]} slots saved (${count})`);
    } catch {
      toast.error('Could not save — check your connection');
    } finally {
      setSavingType(null);
    }
  };

  const designed: Counts = levels.reduce<Counts>((acc, l) => {
    const t = levelTotals(l);
    return { twoWheeler: acc.twoWheeler + t.twoWheeler, fourWheeler: acc.fourWheeler + t.fourWheeler, heavyWheeler: acc.heavyWheeler + t.heavyWheeler };
  }, { twoWheeler: 0, fourWheeler: 0, heavyWheeler: 0 });
  const totals = designed.twoWheeler + designed.fourWheeler + designed.heavyWheeler;

  // Filter slots and non-slot elements (entry, exit, arrows, decor) by active vehicle type
  const hiddenByFilter = (el: LayoutElement) => {
    if (!typeFilter) return false;
    if (isSlotElement(el)) {
      return el.slotGroup!.vehicleType !== typeFilter;
    }
    if (el.ownerType) {
      return el.ownerType !== typeFilter;
    }
    return false;
  };

  const autoSeparateOverlaps = () => {
    if (!level) return;
    const conflicts = findCrossTypeOverlaps(level.elements);
    if (!conflicts.length) {
      toast.info('No overlapping lanes found');
      return;
    }
    const byType: Partial<Record<VehicleType, LayoutElement[]>> = {};
    level.elements.forEach((el) => {
      const vt = isSlotElement(el) ? el.slotGroup!.vehicleType : el.ownerType;
      if (vt) {
        if (!byType[vt]) byType[vt] = [];
        byType[vt]!.push(el);
      }
    });

    const typesOrder: VehicleType[] = ['twoWheeler', 'fourWheeler', 'heavyWheeler'];
    const activeTypes = typesOrder.filter((t) => (byType[t]?.length || 0) > 0);
    if (activeTypes.length <= 1) return;

    const firstType = activeTypes[0];
    const b1 = levelBounds(byType[firstType] || []);
    let nextOffsetX = b1.x2 + 80;

    const newElements = [...level.elements];
    for (let i = 1; i < activeTypes.length; i++) {
      const vt = activeTypes[i];
      const typeElements = byType[vt] || [];
      if (!typeElements.length) continue;
      const b = levelBounds(typeElements);
      const dx = nextOffsetX - b.x1;
      for (let j = 0; j < newElements.length; j++) {
        const item = newElements[j];
        const match = isSlotElement(item)
          ? item.slotGroup!.vehicleType === vt
          : item.ownerType === vt;
        if (match) {
          newElements[j] = { ...item, x: item.x + dx };
        }
      }
      nextOffsetX += (b.x2 - b.x1) + 80;
    }

    commit(levels.map((l) => (l.id === level.id ? { ...l, elements: newElements } : l)));
    toast.success('Separated lanes! Each vehicle type now has its own area.');
  };

  const onFilterType = (t: VehicleType | null) => {
    setTypeFilter(t);
    setSelectedIds([]); // a selected slot of a now-hidden type would leave the transformer floating on nothing
  };
  const hint =
    POINT_TOOLS.includes(tool) ? 'Click to add points · double-click or Enter to finish · Esc to cancel'
    : tool === 'slotArc' ? 'Drag from the centre of the curve outwards'
    : BOX_TOOLS.includes(tool) || tool === 'line' || tool === 'arrow' ? 'Drag to draw (or click for a default size)'
    : tool === 'select' ? 'Drag to move · drag on empty space to select many · Shift+click to add · Space+drag to pan'
    : '';
  const typeHint = typeFilter ? `Editing: ${VEHICLE_LABEL[typeFilter]} slots` : null;

  // ── Render ──
  if (loading) return <div className="flex justify-center py-24"><Loader2 className="h-7 w-7 animate-spin text-teal-600" /></div>;
  if (loadError) return <div className="m-6 p-4 rounded-xl bg-red-50 text-red-700">{loadError}</div>;

  return (
    <div className="flex flex-col h-[calc(100vh-64px)] min-h-[600px] bg-white dark:bg-gray-950">
      {/* Top bar */}
      <div className="flex flex-wrap items-center gap-2 px-3 py-2 border-b border-gray-200 dark:border-gray-800">
        <div className="min-w-0 mr-auto">
          <p className="text-xs text-gray-500">Layout designer</p>
          <p className="font-bold text-gray-900 dark:text-white truncate">{spaceTitle || 'Parking layout'}</p>
        </div>
        <span className={`text-xs font-semibold ${saveState === 'error' ? 'text-red-600' : 'text-gray-500'}`}>
          {saveState === 'saving' ? 'Saving…' : saveState === 'unsaved' ? 'Unsaved changes' : saveState === 'error' ? 'Not saved — retrying on next change' : '✓ Draft saved'}
        </span>
        <span className="text-xs px-2 py-1 rounded-full bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300">
          {publishedAt ? `Live · ${slotMode === 'manual' ? 'customers choose' : slotMode === 'auto' ? 'auto-assign' : 'off'}` : 'Not published yet'}
        </span>
        <button onClick={undo} disabled={!past.current.length} title="Undo (Ctrl+Z)" className="h-9 w-9 flex items-center justify-center rounded-lg border border-gray-200 dark:border-gray-700 disabled:opacity-40"><Undo2 className="h-4 w-4" /></button>
        <button onClick={redo} disabled={!future.current.length} title="Redo (Ctrl+Y)" className="h-9 w-9 flex items-center justify-center rounded-lg border border-gray-200 dark:border-gray-700 disabled:opacity-40"><Redo2 className="h-4 w-4" /></button>
        <button onClick={() => setShowTemplates(true)} className="inline-flex items-center gap-1.5 px-3 h-9 rounded-lg border border-gray-200 dark:border-gray-700 text-sm font-semibold text-gray-700 dark:text-gray-200"><LayoutTemplate className="h-4 w-4" /> Templates</button>
        <button onClick={() => setShowPublish(true)} className="inline-flex items-center gap-1.5 px-4 h-9 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-sm font-bold"><Upload className="h-4 w-4" /> Publish ({totals})</button>
      </div>

      {/* Levels */}
      <div className="flex items-center gap-2 px-3 py-2 border-b border-gray-200 dark:border-gray-800 overflow-x-auto">
        <span className="text-xs font-bold text-gray-500 mr-1">Level</span>
        {levels.map((l) => {
          const t = levelTotals(l);
          const n = t.twoWheeler + t.fourWheeler + t.heavyWheeler;
          return renamingLevel === l.id ? (
            <input key={l.id} autoFocus defaultValue={l.name} maxLength={20}
              onBlur={(e) => renameLevel(l.id, e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') renameLevel(l.id, (e.target as HTMLInputElement).value); if (e.key === 'Escape') setRenamingLevel(null); }}
              className="w-24 px-2 py-1.5 rounded-lg border-2 border-teal-600 text-sm font-bold" />
          ) : (
            <button key={l.id} onClick={() => { setActiveLevelId(l.id); setSelectedIds([]); }} onDoubleClick={() => setRenamingLevel(l.id)}
              title="Double-click to rename"
              className={`flex-shrink-0 px-4 py-1.5 rounded-lg border-2 text-sm font-bold ${l.id === level?.id ? 'border-teal-600 bg-amber-100 text-gray-900' : 'border-gray-300 dark:border-gray-700 text-gray-700 dark:text-gray-200'}`}>
              {l.name} <span className="text-xs font-semibold opacity-60">{n}</span>
            </button>
          );
        })}
        <button onClick={addLevel} className="flex-shrink-0 inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border-2 border-dashed border-gray-300 dark:border-gray-700 text-sm font-semibold text-gray-600 dark:text-gray-300"><Plus className="h-4 w-4" /> Add level</button>
        <span className="ml-auto flex gap-1 flex-shrink-0">
          <button onClick={() => level && setRenamingLevel(level.id)} title="Rename level" className="h-8 w-8 flex items-center justify-center rounded-lg text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-800"><Pencil className="h-4 w-4" /></button>
          <button onClick={duplicateLevel} title="Duplicate level" className="h-8 w-8 flex items-center justify-center rounded-lg text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-800"><Copy className="h-4 w-4" /></button>
          <button onClick={deleteLevel} disabled={levels.length < 2} title="Delete level" className="h-8 w-8 flex items-center justify-center rounded-lg text-gray-500 hover:bg-red-50 hover:text-red-600 disabled:opacity-30"><Trash2 className="h-4 w-4" /></button>
        </span>
      </div>

      <CapacityBar
        registered={capacity}
        designed={designed}
        filter={typeFilter}
        onFilter={onFilterType}
        savedCounts={savedTypeCounts}
        savingType={savingType}
        onSaveType={(t) => saveType(t, designed[t])}
      />

      <div className="flex flex-1 min-h-0">
        {/* Toolbar */}
        <div className="flex flex-col gap-1 p-2 border-r border-gray-200 dark:border-gray-800 overflow-y-auto">
          {DRAW_TOOLS.map(toolBtn)}
          <div className="my-1 border-t border-gray-200 dark:border-gray-700" />
          <span className="text-[10px] font-bold text-center text-teal-700 dark:text-teal-300 uppercase">Slots</span>
          {SLOT_TOOLS.map(toolBtn)}
        </div>

        {/* Canvas */}
        <div className="relative flex-1 min-w-0">
          <div
            ref={wrapRef}
            className="absolute inset-0"
            style={{
              cursor: panning ? 'grab' : tool === 'select' ? 'default' : 'crosshair',
              backgroundColor: '#f8fafc',
              backgroundImage: 'radial-gradient(#cbd5e1 1px, transparent 1px)',
              backgroundSize: `${20 * view.scale}px ${20 * view.scale}px`,
              backgroundPosition: `${view.x}px ${view.y}px`,
            }}
          >
            <Stage
              ref={stageRef}
              width={size.w}
              height={size.h}
              x={view.x}
              y={view.y}
              scaleX={view.scale}
              scaleY={view.scale}
              draggable={panning}
              onDragEnd={(e) => { if (e.target === e.target.getStage()) setView((v) => ({ ...v, x: e.target.x(), y: e.target.y() })); }}
              onWheel={(e) => {
                e.evt.preventDefault();
                const stage = stageRef.current!;
                const p = stage.getPointerPosition() || undefined;
                zoomAt(e.evt.deltaY > 0 ? 1 / 1.08 : 1.08, p);
              }}
              onMouseDown={onMouseDown}
              onTouchStart={onMouseDown}
              onMouseMove={onMouseMove}
              onTouchMove={onMouseMove}
              onMouseUp={onMouseUp}
              onTouchEnd={onMouseUp}
              onDblClick={() => { if (POINT_TOOLS.includes(tool)) finishPoints(); }}
            >
              <Layer>
                {elements.map((el) => (
                  <ElementNode
                    key={el.id}
                    el={el}
                    selected={selectedIds.includes(el.id)}
                    groupProps={
                      hiddenByFilter(el)
                        ? { ...elementProps(el), opacity: 0, listening: false, draggable: false }
                        : elementProps(el)
                    }
                  />
                ))}
                {drawing && <ElementNode el={drawing} groupProps={{ listening: false, opacity: 0.75 }} />}
                {marquee && (
                  <Rect
                    x={Math.min(marquee.x1, marquee.x2)} y={Math.min(marquee.y1, marquee.y2)}
                    width={Math.abs(marquee.x2 - marquee.x1)} height={Math.abs(marquee.y2 - marquee.y1)}
                    fill="rgba(13,148,136,0.08)" stroke="#0d9488" strokeWidth={1 / view.scale} dash={[4, 4]} listening={false}
                  />
                )}
                <Transformer
                  ref={trRef}
                  rotateEnabled
                  rotationSnaps={[0, 45, 90, 135, 180, 225, 270, 315]}
                  anchorSize={9}
                  padding={8}
                  borderStroke="#0d9488"
                  anchorStroke="#0d9488"
                  onTransformEnd={onTransformEnd}
                  boundBoxFunc={(oldBox, box) => {
                    if (Math.abs(box.rotation - oldBox.rotation) > 0.001) return box;
                    if (oldBox.width < 10 || oldBox.height < 10) return box;
                    if (box.width < 10 || box.height < 10) return oldBox;
                    return box;
                  }}
                />
              </Layer>
            </Stage>
          </div>

          {!elements.length && !drawing && (
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
              <div className="text-center p-6 rounded-2xl bg-white/90 dark:bg-gray-900/90 shadow-lg pointer-events-auto max-w-sm">
                <p className="text-lg font-bold text-gray-900 dark:text-white">Level {level?.name} is empty</p>
                <p className="text-sm text-gray-500 mt-1">Pick a template to start fast, or draw your own with the tools on the left.</p>
                <button onClick={() => setShowTemplates(true)} className="mt-4 inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-teal-600 text-white font-bold"><LayoutTemplate className="h-4 w-4" /> Choose a template</button>
              </div>
            </div>
          )}

          {(hint || typeHint) && (
            <div className="absolute top-3 left-1/2 -translate-x-1/2 flex items-center gap-2 px-3 py-1.5 rounded-full bg-gray-900/80 text-white text-xs pointer-events-none whitespace-nowrap max-w-[90%] truncate">
              {typeHint && (
                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-bold" style={{ background: typeFilter ? VEHICLE_COLORS[typeFilter].stroke : undefined }}>
                  {typeHint}
                </span>
              )}
              {hint && <span>{hint}</span>}
            </div>
          )}

          {overlaps.length > 0 && (
            <div className="absolute top-12 left-1/2 -translate-x-1/2 flex items-center gap-2.5 px-3.5 py-1.5 rounded-full bg-amber-600/90 text-white text-xs font-semibold shadow-md backdrop-blur z-20 whitespace-nowrap">
              <span>⚠️ {overlaps.length} lane overlap{overlaps.length > 1 ? 's' : ''} detected on this level</span>
              <button
                type="button"
                onClick={autoSeparateOverlaps}
                className="px-2 py-0.5 rounded-md bg-white text-amber-900 font-bold hover:bg-amber-50 text-[11px] shadow-sm transition-transform active:scale-95"
              >
                Auto-separate lanes
              </button>
            </div>
          )}

          <div className="absolute left-3 bottom-3 flex items-center gap-1 p-1 rounded-xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 shadow-sm">
            <button onClick={() => zoomAt(0.8)} aria-label="Zoom out" className="h-8 w-8 flex items-center justify-center rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800"><Minus className="h-4 w-4" /></button>
            <span className="w-12 text-center text-xs font-semibold tabular-nums">{Math.round(view.scale * 100)}%</span>
            <button onClick={() => zoomAt(1.25)} aria-label="Zoom in" className="h-8 w-8 flex items-center justify-center rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800"><Plus className="h-4 w-4" /></button>
            <button onClick={fit} aria-label="Fit to screen" title="Fit to screen" className="h-8 w-8 flex items-center justify-center rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800"><Maximize2 className="h-4 w-4" /></button>
            <button onClick={() => setSnap((s) => !s)} title="Snap to grid" className={`h-8 w-8 flex items-center justify-center rounded-lg ${snap ? 'bg-teal-100 text-teal-700' : 'hover:bg-gray-100'}`}><Magnet className="h-4 w-4" /></button>
          </div>
        </div>

        {/* Properties */}
        <aside className="hidden md:block w-72 flex-shrink-0 border-l border-gray-200 dark:border-gray-800 p-4 overflow-y-auto">
          <PropertiesPanel
            level={level}
            allLevels={levels}
            selected={selected}
            onChange={updateElement}
            onDelete={deleteSelected}
            onDuplicate={() => duplicate()}
            onOrder={order}
          />
        </aside>
      </div>

      {/* Mobile properties sheet */}
      {selected.length > 0 && (
        <div className="md:hidden max-h-[45vh] overflow-y-auto border-t border-gray-200 dark:border-gray-800 p-4 bg-white dark:bg-gray-900">
          <div className="flex justify-end -mt-1 mb-1">
            <button onClick={() => setSelectedIds([])} aria-label="Close" className="p-1 text-gray-500"><X className="h-4 w-4" /></button>
          </div>
          <PropertiesPanel level={level} allLevels={levels} selected={selected} onChange={updateElement}
            onDelete={deleteSelected} onDuplicate={() => duplicate()} onOrder={order} />
        </div>
      )}

      <TemplatesModal open={showTemplates} onClose={() => setShowTemplates(false)} onPick={applyTemplate} />
      <PublishModal
        open={showPublish}
        onClose={() => setShowPublish(false)}
        spaceId={spaceId}
        currentMode={slotMode}
        beforePublish={save}
        onPublished={(r) => {
          setShowPublish(false);
          setSlotMode(r.slotMode);
          setPublishedAt(new Date().toISOString());
          // Publishing sets the registered capacity to the layout's counts
          setCapacity({ ...designed, total: totals, perType: true });
          setSavedTypeCounts({ ...designed });
          toast.success(`Published — ${r.total} slots are now live`);
        }}
      />
    </div>
  );
}
