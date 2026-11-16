import { Router } from 'express';
import { asyncHandler } from '../middlewares/error.middleware.js';
import { protect, superAdminOnly } from '../middlewares/auth.js';
import {
  getPublicTopics,
  getAdminTopics,
  getTopic,
  createTopic,
  updateTopic,
  toggleTopic,
  deleteTopic,
} from '../controllers/aiSupport.controller.js';

const router = Router();

// Public: user-facing AI chat endpoint to fetch active topics
router.get('/topics', asyncHandler(getPublicTopics));

// Super Admin dedicated AI support management endpoints
router.get('/admin/topics', protect, superAdminOnly, asyncHandler(getAdminTopics));
router.get('/admin/topics/:id', protect, superAdminOnly, asyncHandler(getTopic));
router.post('/admin/topics', protect, superAdminOnly, asyncHandler(createTopic));
router.put('/admin/topics/:id', protect, superAdminOnly, asyncHandler(updateTopic));
router.patch('/admin/topics/:id/toggle', protect, superAdminOnly, asyncHandler(toggleTopic));
router.delete('/admin/topics/:id', protect, superAdminOnly, asyncHandler(deleteTopic));

export default router;
