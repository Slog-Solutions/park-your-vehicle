// backend/services/layout.service.js
// Draft / publish lifecycle of a parking layout and generation of the real
// ParkingSlot documents from its slot groups.
import ParkingSpace from '../models/ParkingSpace.js';
import Booking from '../models/Booking.js';
import { Reservation } from '../models/Reservation.js';
import { ParkingLayout } from '../models/ParkingLayout.js';
import { ParkingSlot } from '../models/ParkingSlot.js';
import { withLock } from './lockService.js';
import {
  MAX_SLOTS_PER_GROUP,
  MAX_SLOTS_PER_SPACE,
  SLOT_VEHICLE_TYPES,
  VEHICLE_LABEL,
  groupCount,
  isSlotElement,
  slotLabel,
} from '../utils/slotLabels.js';
import { findCrossTypeOverlaps } from '../utils/layoutGeometry.js';

const fail = (status, message, code, details) => {
  const e = new Error(message);
  e.status = status;
  if (code) e.code = code;
  if (details) e.details = details;
  return e;
};

const MAX_LEVELS = 20;
const MAX_ELEMENTS_PER_LEVEL = 1500;

// Statuses where a booking still needs its slot (now or in the future).
const LIVE_BOOKING_STATUSES = ['pending', 'accepted', 'confirmed', 'active', 'overdue'];

/** Load a space and check the caller owns it (req.user is the seller, also for operators). */
export const getOwnedSpace = async (spaceId, user) => {
  const space = await ParkingSpace.findById(spaceId);
  if (!space || space.isDeleted) throw fail(404, 'Parking space not found');
  const isAdmin = !!(user?.isAdmin || user?.isSuperAdmin);
  if (!isAdmin && space.owner?.toString() !== user?._id?.toString()) {
    throw fail(403, 'Not authorized for this parking space');
  }
  return space;
};

/** Basic shape validation of incoming levels (geometry stays opaque). */
const sanitizeLevels = (levels) => {
  if (!Array.isArray(levels)) throw fail(400, 'levels must be an array');
  if (levels.length > MAX_LEVELS) throw fail(400, `At most ${MAX_LEVELS} levels are allowed`);
  const ids = new Set();
  return levels.map((lvl, i) => {
    const id = String(lvl?.id || '').slice(0, 64);
    const name = String(lvl?.name || '').trim().slice(0, 20);
    if (!id || !name) throw fail(400, 'Every level needs an id and a name');
    if (ids.has(id)) throw fail(400, 'Duplicate level id');
    ids.add(id);
    const elements = Array.isArray(lvl.elements) ? lvl.elements : [];
    if (elements.length > MAX_ELEMENTS_PER_LEVEL) {
      throw fail(400, `Level ${name} has too many shapes (max ${MAX_ELEMENTS_PER_LEVEL})`);
    }
    return {
      id,
      name,
      order: Number.isFinite(Number(lvl.order)) ? Number(lvl.order) : i,
      canvas: {
        width: Math.min(20000, Math.max(200, Number(lvl?.canvas?.width) || 1600)),
        height: Math.min(20000, Math.max(200, Number(lvl?.canvas?.height) || 1000)),
      },
      pricingTier: null,
      elements: elements
        .filter((el) => el && typeof el === 'object' && typeof el.id === 'string' && el.id.length <= 64)
        .map((el) => JSON.parse(JSON.stringify(el))), // strip prototypes / functions
    };
  });
};

const emptyLevels = () => [{ id: 'L1', name: 'L1', order: 0, canvas: { width: 1600, height: 1000 }, elements: [] }];

export const getDraft = async ({ spaceId, user }) => {
  const space = await getOwnedSpace(spaceId, user);
  const layout = await ParkingLayout.findOne({ parkingSpace: space._id }).lean();
  return {
    spaceId: space._id,
    title: space.title,
    slotMode: space.slotMode || 'none',
    capacity: registeredCapacity(space),
    levels: layout?.draft?.levels?.length ? layout.draft.levels : emptyLevels(),
    draftUpdatedAt: layout?.draft?.updatedAt || null,
    publishedVersion: layout?.publishedVersion || 0,
    publishedAt: layout?.publishedAt || null,
  };
};

export const saveDraft = async ({ spaceId, user, levels }) => {
  const space = await getOwnedSpace(spaceId, user);
  const clean = sanitizeLevels(levels);
  const now = new Date();
  await ParkingLayout.updateOne(
    { parkingSpace: space._id },
    { $set: { draft: { levels: clean, updatedAt: now, updatedBy: user._id } } },
    { upsert: true }
  );
  return { draftUpdatedAt: now };
};

/** Turn levels into the list of slots they describe. Throws on invalid/duplicate. */
export const buildSlotsFromLevels = (levels) => {
  const slots = [];
  const problems = [];
  const levelNames = new Set();

  [...levels].sort((a, b) => a.order - b.order).forEach((lvl, levelOrder) => {
    const lname = lvl.name.toUpperCase();
    if (levelNames.has(lname)) problems.push(`Two levels are named "${lvl.name}"`);
    levelNames.add(lname);

    for (const el of lvl.elements || []) {
      if (!isSlotElement(el)) continue;
      const g = el.slotGroup;
      const count = groupCount(el);
      if (count < 1) { problems.push(`A slot group on ${lvl.name} has no slots`); continue; }
      if (count > MAX_SLOTS_PER_GROUP) { problems.push(`A slot group on ${lvl.name} has more than ${MAX_SLOTS_PER_GROUP} slots`); continue; }
      if (!SLOT_VEHICLE_TYPES.includes(g.vehicleType)) {
        problems.push(`Slot group ${slotLabel(g, 0)} on ${lvl.name} needs a vehicle type`);
        continue;
      }
      const disabled = new Set((Array.isArray(g.disabled) ? g.disabled : []).map(Number));
      for (let i = 0; i < count; i++) {
        if (disabled.has(i)) continue;
        const label = slotLabel(g, i);
        slots.push({
          key: `${el.id}:${i}`,
          levelId: lvl.id,
          levelName: lvl.name,
          levelOrder,
          groupId: el.id,
          index: i,
          label,
          code: `${lvl.name}-${label}`,
          vehicleType: g.vehicleType,
          tags: Array.isArray(g.tags) ? g.tags.map(String).slice(0, 10) : [],
        });
      }
    }

    // Two vehicle types can't share the same ground space on one level —
    // different levels overlapping is fine (that's just different floors).
    for (const c of findCrossTypeOverlaps(lvl.elements)) {
      problems.push(
        `${c.aName} (${VEHICLE_LABEL[c.aType]}) overlaps ${c.bName} (${VEHICLE_LABEL[c.bType]}) on ${lvl.name} — move one of them so they don't share the same space`
      );
    }
  });

  if (slots.length > MAX_SLOTS_PER_SPACE) problems.push(`A parking space can have at most ${MAX_SLOTS_PER_SPACE} slots`);

  const seen = new Map();
  for (const s of slots) {
    if (seen.has(s.code)) problems.push(`Slot ${s.code} appears more than once — change a prefix or starting number`);
    seen.set(s.code, true);
  }
  return { slots, problems: [...new Set(problems)] };
};

/**
 * Compare a draft with the published slots: which slots are added, removed,
 * or changed type, and which removed/changed slots still have bookings.
 */
const findConflicts = async (spaceId, desired) => {
  const existing = await ParkingSlot.find({ parkingSpace: spaceId, isActive: true }).lean();
  const desiredByKey = new Map(desired.map((s) => [s.key, s]));

  const affected = []; // slots that disappear or change vehicle type
  for (const ex of existing) {
    const next = desiredByKey.get(ex.key);
    if (!next) affected.push({ slot: ex, reason: 'removed' });
    else if (next.vehicleType !== ex.vehicleType) affected.push({ slot: ex, reason: 'vehicleTypeChanged' });
  }
  if (!affected.length) return { existing, conflicts: [] };

  const ids = affected.map((a) => a.slot._id);
  const now = new Date();
  const [bookings, holds] = await Promise.all([
    Booking.find({
      parkingSpace: spaceId,
      'slot.slotId': { $in: ids },
      status: { $in: LIVE_BOOKING_STATUSES },
      $or: [{ endTime: null }, { endTime: { $gt: now } }, { status: 'overdue' }],
    })
      .select('slot vehicleNumber customerName status startTime endTime bookingType')
      .lean(),
    Reservation.find({
      parkingSpace: spaceId,
      'slot.slotId': { $in: ids },
      status: { $in: ['held_soft', 'held_hard', 'slot_claim'] },
      expiresAt: { $gt: now },
    })
      .select('slot startTime endTime')
      .lean(),
  ]);

  const conflicts = [];
  for (const a of affected) {
    const id = a.slot._id.toString();
    const b = bookings.filter((x) => x.slot?.slotId?.toString() === id);
    const h = holds.filter((x) => x.slot?.slotId?.toString() === id);
    if (!b.length && !h.length) continue;
    conflicts.push({
      slotId: a.slot._id,
      code: a.slot.code,
      reason: a.reason,
      bookings: b.map((x) => ({
        bookingId: x._id,
        vehicleNumber: x.vehicleNumber || null,
        customerName: x.customerName || null,
        status: x.status,
        bookingType: x.bookingType,
        startTime: x.startTime,
        endTime: x.endTime,
      })),
      activeHolds: h.length,
    });
  }
  return { existing, conflicts };
};

/** Dry run used by the designer before publishing. */
export const previewPublish = async ({ spaceId, user }) => {
  const space = await getOwnedSpace(spaceId, user);
  const layout = await ParkingLayout.findOne({ parkingSpace: space._id }).lean();
  const levels = layout?.draft?.levels || [];
  const { slots, problems } = buildSlotsFromLevels(levels);
  const { existing, conflicts } = await findConflicts(space._id, slots);
  const existingKeys = new Set(existing.map((e) => e.key));
  const desiredKeys = new Set(slots.map((s) => s.key));
  return {
    problems,
    conflicts,
    capacity: compareCapacity(space, countByType(slots)),
    totals: countByType(slots),
    added: slots.filter((s) => !existingKeys.has(s.key)).length,
    removed: existing.filter((e) => !desiredKeys.has(e.key)).length,
    total: slots.length,
  };
};

/** Capacity the seller registered for the space (per vehicle type when known). */
export const registeredCapacity = (space) => {
  const v = space?.vehicleSpots || {};
  const reg = {
    twoWheeler: Number(v.twoWheeler) || 0,
    fourWheeler: Number(v.fourWheeler) || 0,
    heavyWheeler: Number(v.heavyWheeler) || 0,
  };
  const perTypeTotal = reg.twoWheeler + reg.fourWheeler + reg.heavyWheeler;
  return { ...reg, total: perTypeTotal || Number(space?.totalSpots) || 0, perType: perTypeTotal > 0 };
};

/**
 * Compare the designed slots with the registered capacity. Spaces registered
 * with per-vehicle counts are compared type by type; older spaces that only
 * have a total are compared on the total.
 */
export const compareCapacity = (space, totals) => {
  const registered = registeredCapacity(space);
  const designedTotal = totals.twoWheeler + totals.fourWheeler + totals.heavyWheeler;
  const mismatches = registered.perType
    ? SLOT_VEHICLE_TYPES.filter((t) => registered[t] !== totals[t]).map((t) => ({
        vehicleType: t,
        registered: registered[t],
        designed: totals[t],
      }))
    : registered.total !== designedTotal
      ? [{ vehicleType: 'all', registered: registered.total, designed: designedTotal }]
      : [];
  return { registered, designed: { ...totals, total: designedTotal }, mismatches };
};

const countByType = (slots) => {
  const t = { twoWheeler: 0, fourWheeler: 0, heavyWheeler: 0 };
  slots.forEach((s) => { t[s.vehicleType] += 1; });
  return t;
};

/**
 * Publish the draft: validate, refuse if bookings would lose their slot,
 * upsert slots (stable keys), deactivate removed ones and sync capacity.
 * Runs under the same per-vehicle-type locks the booking flow uses, so no
 * slot can be assigned while the slot set is changing.
 */
export const publishLayout = async ({ spaceId, user, slotMode, confirmCapacityChange = false }) => {
  const space = await getOwnedSpace(spaceId, user);
  if (slotMode !== undefined && !['manual', 'auto'].includes(slotMode)) {
    throw fail(400, 'slotMode must be "manual" or "auto"');
  }

  const run = async () => {
    const layout = await ParkingLayout.findOne({ parkingSpace: space._id });
    const levels = layout?.draft?.levels || [];
    if (!levels.length) throw fail(400, 'Nothing to publish — draw your layout first');

    const { slots, problems } = buildSlotsFromLevels(levels);
    if (problems.length) throw fail(400, 'Please fix the layout before publishing', 'LAYOUT_INVALID', { problems });
    if (!slots.length) throw fail(400, 'Add at least one slot group before publishing', 'LAYOUT_INVALID', { problems: ['No slots in the layout'] });

    // The layout must match the registered capacity, unless the seller has
    // explicitly confirmed they want to change their capacity to the layout.
    const capacity = compareCapacity(space, countByType(slots));
    if (capacity.mismatches.length && !confirmCapacityChange) {
      throw fail(
        409,
        'The number of slots in your layout does not match the capacity registered for this parking.',
        'LAYOUT_CAPACITY_MISMATCH',
        { capacity }
      );
    }

    const { existing, conflicts } = await findConflicts(space._id, slots);
    if (conflicts.length) {
      throw fail(409, 'Some slots you removed or changed still have bookings. Move those bookings first.', 'LAYOUT_SLOT_CONFLICT', { conflicts });
    }

    const desiredKeys = new Set(slots.map((s) => s.key));
    const ops = slots.map((s) => ({
      updateOne: {
        filter: { parkingSpace: space._id, key: s.key },
        update: { $set: { ...s, isActive: true } },
        upsert: true,
      },
    }));
    const removedKeys = existing.filter((e) => !desiredKeys.has(e.key)).map((e) => e.key);
    if (removedKeys.length) {
      ops.push({
        updateMany: {
          filter: { parkingSpace: space._id, key: { $in: removedKeys } },
          update: { $set: { isActive: false } },
        },
      });
    }
    await ParkingSlot.bulkWrite(ops, { ordered: false });

    // Capacity now comes from the drawn slots.
    const totals = countByType(slots);
    const nextMode = slotMode || (space.slotMode && space.slotMode !== 'none' ? space.slotMode : 'auto');
    await ParkingSpace.updateOne(
      { _id: space._id },
      {
        $set: {
          vehicleSpots: totals,
          totalSpots: totals.twoWheeler + totals.fourWheeler + totals.heavyWheeler,
          slotMode: nextMode,
        },
      }
    );

    const now = new Date();
    layout.published = { levels: layout.draft.levels, updatedAt: now, updatedBy: user._id };
    layout.publishedVersion = (layout.publishedVersion || 0) + 1;
    layout.publishedAt = now;
    await layout.save();

    return {
      publishedVersion: layout.publishedVersion,
      publishedAt: now,
      slotMode: nextMode,
      totals,
      total: slots.length,
      removed: removedKeys.length,
    };
  };

  // Lock order is fixed (same keys as holdSlot / walk-in) to avoid deadlocks.
  const key = (t) => `lock:parking:${space._id}:${t}`;
  return withLock(key('twoWheeler'), 15000, () =>
    withLock(key('fourWheeler'), 15000, () => withLock(key('heavyWheeler'), 15000, run))
  );
};

/** Public, read-only layout for buyers and the slot map (no personal data). */
export const getPublished = async ({ spaceId }) => {
  const space = await ParkingSpace.findById(spaceId).select('title slotMode isDeleted').lean();
  if (!space || space.isDeleted) throw fail(404, 'Parking space not found');
  const layout = await ParkingLayout.findOne({ parkingSpace: space._id }).select('published publishedVersion').lean();
  if (!layout?.published || !space.slotMode || space.slotMode === 'none') {
    return { spaceId: space._id, slotMode: 'none', levels: [], slots: [] };
  }
  const slots = await ParkingSlot.find({ parkingSpace: space._id, isActive: true })
    .select('key levelId levelName groupId index label code vehicleType tags')
    .sort({ levelOrder: 1, code: 1 })
    .lean();
  return {
    spaceId: space._id,
    title: space.title,
    slotMode: space.slotMode,
    publishedVersion: layout.publishedVersion,
    levels: layout.published.levels,
    slots: slots.map((s) => ({ ...s, id: s._id, _id: undefined })),
  };
};

export const setSlotMode = async ({ spaceId, user, slotMode }) => {
  const space = await getOwnedSpace(spaceId, user);
  if (!['none', 'manual', 'auto'].includes(slotMode)) throw fail(400, 'slotMode must be none, manual or auto');
  if (slotMode !== 'none') {
    const hasSlots = await ParkingSlot.exists({ parkingSpace: space._id, isActive: true });
    if (!hasSlots) throw fail(400, 'Publish a layout before turning on slot assignment');
  }
  space.slotMode = slotMode;
  await space.save();
  return { slotMode };
};
