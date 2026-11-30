import { validateUploadMagicBytes } from '../middlewares/upload.js';
/**
 * @openapi
 * tags:
 *   - name: Parking
 *     description: Parking space management
 *
 * /api/parking:
 *   get:
 *     tags: [Parking]
 *     summary: Get all parking spaces
 *
 * /api/parking/my-spaces:
 *   get:
 *     tags: [Parking]
 *     security:
 *       - bearerAuth: []
 *     summary: Get the parking spaces owned by logged in user
 *
 * /api/parking/{id}:
 *   get:
 *     tags: [Parking]
 *     summary: Get parking space by ID
 */


import express from 'express';
import { protect, blockCustomerCare } from '../middlewares/auth.js';
import { cacheMiddleware } from '../middlewares/cache.js';
import * as layout from '../controllers/layout.controller.js';
import {
  registerParkingSpace,
  updateParkingSpace,
  deleteParkingSpace,
  getParkingSpaces,
  getParkingSpacesByVehicle,
  getParkingSpaceById,
  getMyParkingSpaces,
  getParkingSpaceAvailability,
  setOnlineStatus,
  updateParkingSlots,
  updateReservePercent,
  updateParkingPricing,
  getParkingSpaceInsights,
  getSlotGrid,
} from '../controllers/parking.controller.js';
import multer from 'multer';
import path from 'path';
import fs from 'fs';

const uploadDir = path.join(process.cwd(), 'uploads');
if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });

// Use memory storage so files are available as buffers (req.files[].buffer)
const storage = multer.memoryStorage();

// Accept only images; prevents Multer errors that can drop body fields
const fileFilter = (req, file, cb) => {
  if (file && file.mimetype && /^image\//.test(file.mimetype)) return cb(null, true);
  const err = new Error('Only image uploads are allowed');
  err.status = 400;
  return cb(err, false);
};

export const upload = multer({
  storage,
  fileFilter,
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB limit
});

const router = express.Router();

router.post('/', protect, blockCustomerCare, upload.array('photos', 10), registerParkingSpace);
router.put('/:id', protect, blockCustomerCare, upload.array('photos', 10), updateParkingSpace);
router.patch('/:id', protect, blockCustomerCare, upload.array('photos', 10), updateParkingSpace);

// Specific routes before parameterized ones
router.get('/filter-by-vehicle', getParkingSpacesByVehicle);
router.get('/my-spaces', protect, blockCustomerCare, getMyParkingSpaces);
router.get('/:id/availability', protect, getParkingSpaceAvailability);
router.get('/:id/insights', getParkingSpaceInsights);
router.get('/:id/slot-grid', protect, getSlotGrid);

// ── Parking layout designer (seller / operators with parking.edit) ──
router.get('/:id/layout', protect, layout.getDraft);
router.put('/:id/layout', protect, layout.saveDraft);
router.get('/:id/layout/preview', protect, layout.previewPublish);
router.post('/:id/layout/publish', protect, layout.publish);
router.patch('/:id/slot-mode', protect, layout.setSlotMode);
// Public, read-only (buyers): published layout + free/taken slots (cached 30 mins)
router.get('/:id/layout/published', cacheMiddleware(1800, { prefix: 'layout:published' }), layout.getPublished);
router.get('/:id/slots/availability', layout.getSlotAvailability);
// ── Slot control panel (seller / operators) ──
router.get('/:id/slots/live', protect, layout.getLive);
router.get('/:id/slots/timeline', protect, layout.getTimeline);
router.post('/:id/slots/:slotId/blocks', protect, layout.createBlock);
router.delete('/:id/slots/blocks/:blockId', protect, layout.deleteBlock);
// Space details (cached 10 mins)
router.get('/:id', cacheMiddleware(600, { prefix: 'parking:space' }), getParkingSpaceById);

// Reserve and pricing patch routes
router.patch('/:id/reserve', protect, blockCustomerCare, updateReservePercent);
router.patch('/:id/pricing', protect, blockCustomerCare, updateParkingPricing);

// New route: toggle per-space online status
router.patch('/:id/online', protect, blockCustomerCare, setOnlineStatus);

router.patch('/:id/slots', protect, blockCustomerCare, updateParkingSlots); 
router.delete('/:id', protect, blockCustomerCare, deleteParkingSpace);
router.get('/', getParkingSpaces);

export default router;
