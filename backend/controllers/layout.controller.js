// backend/controllers/layout.controller.js
// Parking layout designer + slot control panel endpoints.
import * as layoutService from '../services/layout.service.js';
import * as slotService from '../services/slot.service.js';
import { clearCachePattern } from '../middlewares/cache.js';
import { logger } from '../utils/logger.js';

const run = (fn, status = 200) => async (req, res) => {
  try {
    const data = await fn(req);
    return res.status(status).json({ success: true, data });
  } catch (error) {
    if (error.status) {
      return res.status(error.status).json({
        success: false,
        message: error.message,
        ...(error.code && { code: error.code }),
        ...(error.details && { details: error.details }),
      });
    }
    logger.error('[layout] error:', error);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
};

const parseDate = (v) => (v && !isNaN(new Date(v)) ? new Date(v) : null);

// ── Designer ──
export const getDraft = run((req) => layoutService.getDraft({ spaceId: req.params.id, user: req.user }));
export const saveDraft = run((req) =>
  layoutService.saveDraft({ spaceId: req.params.id, user: req.user, levels: req.body?.levels }));
export const previewPublish = run((req) => layoutService.previewPublish({ spaceId: req.params.id, user: req.user }));
export const publish = run(async (req) => {
  const result = await layoutService.publishLayout({
    spaceId: req.params.id,
    user: req.user,
    slotMode: req.body?.slotMode,
    confirmCapacityChange: req.body?.confirmCapacityChange === true,
  });
  await clearCachePattern(`*${req.params.id}*`);
  return result;
});
export const setSlotMode = run(async (req) => {
  const result = await layoutService.setSlotMode({ spaceId: req.params.id, user: req.user, slotMode: req.body?.slotMode });
  await clearCachePattern(`*${req.params.id}*`);
  return result;
});

// ── Public (buyers) ──
export const getPublished = run((req) => layoutService.getPublished({ spaceId: req.params.id }));
export const getSlotAvailability = run((req) => {
  const start = parseDate(req.query.start);
  const end = parseDate(req.query.end);
  if (!start || !end) {
    const e = new Error('start and end are required'); e.status = 400; throw e;
  }
  return slotService.getAvailabilityMap({
    spaceId: req.params.id,
    start,
    end,
    vehicleType: req.query.vehicleType || undefined,
  });
});

// ── Control panel (seller / operator) ──
export const getLive = run(async (req) => {
  const space = await layoutService.getOwnedSpace(req.params.id, req.user);
  return slotService.getLiveStatus({ space, at: req.query.at });
});
export const getTimeline = run(async (req) => {
  const space = await layoutService.getOwnedSpace(req.params.id, req.user);
  return slotService.getTimeline({ space, date: req.query.date });
});
export const createBlock = run(async (req) => {
  const space = await layoutService.getOwnedSpace(req.params.id, req.user);
  const { start, end, reason } = req.body || {};
  return slotService.createBlock({ space, slotId: req.params.slotId, start, end, reason, user: req.operator || req.user });
}, 201);
export const deleteBlock = run(async (req) => {
  const space = await layoutService.getOwnedSpace(req.params.id, req.user);
  return slotService.deleteBlock({ space, blockId: req.params.blockId, user: req.operator || req.user });
});

// ── Booking slot move (booking router) ──
export const moveBookingSlot = run((req) =>
  slotService.moveBookingSlot({ bookingId: req.params.id, slotId: req.body?.slotId, user: req.user }));
