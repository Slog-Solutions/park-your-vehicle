import express from 'express';
import {
  getLatestPublishedTerms,
  getCurrentDraft,
  createTermsDraft,
  updateTerms,
  publishTerms,
  getVersionHistory,
} from '../controllers/termsConditions.controller.js';
import { protect, adminOnly } from '../middlewares/auth.js';
import { cacheMiddleware } from '../middlewares/cache.js';

const router = express.Router();

// Public Routes (cached for 24 hours)
router.get('/latest', cacheMiddleware(86400, { prefix: 'legal:terms' }), getLatestPublishedTerms);

// Admin Routes (Protected by protect and adminOnly)
router.get('/draft', protect, adminOnly, getCurrentDraft);
router.get('/history', protect, adminOnly, getVersionHistory);
router.post('/', protect, adminOnly, createTermsDraft);
router.put('/:id', protect, adminOnly, updateTerms);
router.patch('/:id/publish', protect, adminOnly, publishTerms);

export default router;
