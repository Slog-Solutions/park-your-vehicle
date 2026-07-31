// backend/routes/police.js
import express from 'express';
import { protect, policeOnly } from '../middlewares/auth.js';
import {
  getPoliceDashboard,
  getOfficers,
  updateLocation,
  updateStatus,
} from '../controllers/police.controller.js';

const router = express.Router();

// All police routes require authentication and police role
router.use(protect, policeOnly);

router.get('/dashboard', getPoliceDashboard);
router.get('/officers', getOfficers);
router.patch('/location', updateLocation);
router.patch('/status', updateStatus);

export default router;
