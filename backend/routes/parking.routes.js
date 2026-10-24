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
import { protect } from '../middlewares/auth.js';
import {
  registerParkingSpace,
  updateParkingSpace,
  deleteParkingSpace,
  getParkingSpaces,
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

router.post('/', protect, upload.array('photos', 10), registerParkingSpace);
router.put('/:id', protect, upload.array('photos', 10), updateParkingSpace);
router.patch('/:id', protect, upload.array('photos', 10), updateParkingSpace);

// Specific routes before parameterized ones
router.get('/my-spaces', protect, getMyParkingSpaces);
router.get('/:id/availability', protect, getParkingSpaceAvailability);
router.get('/:id/insights', getParkingSpaceInsights);
router.get('/:id/slot-grid', protect, getSlotGrid);
router.get('/:id', getParkingSpaceById);

// Reserve and pricing patch routes
router.patch('/:id/reserve', protect, updateReservePercent);
router.patch('/:id/pricing', protect, updateParkingPricing);

// New route: toggle per-space online status
router.patch('/:id/online', protect, setOnlineStatus);

router.patch('/:id/slots', protect, updateParkingSlots); 
router.delete('/:id', protect, deleteParkingSpace);
router.get('/', getParkingSpaces);

export default router;