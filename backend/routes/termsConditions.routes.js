import express from 'express';
import {
  getLatestPublishedTerms,
  getCurrentDraft,
  createTermsDraft,
  updateTerms,
  publishTerms,
  getVersionHistory,
} from '../controllers/termsConditions.controller.js';
import { protect, adminOnly } from '../middleware/auth.js';
import { validate } from '../middleware/validation.js';
import {
  createTermsDraftSchema,
  updateTermsSchema,
  publishTermsParamsSchema
} from '../schemas/termsConditions/index.js';

const router = express.Router();

// Public Routes
router.get('/latest', getLatestPublishedTerms);

// Admin Routes (Protected by protect and adminOnly)
router.get('/draft', protect, adminOnly, getCurrentDraft);
router.get('/history', protect, adminOnly, getVersionHistory);
router.post('/', protect, adminOnly, validate({ body: createTermsDraftSchema }), createTermsDraft);
router.put('/:id', protect, adminOnly, validate(updateTermsSchema), updateTerms);
router.patch('/:id/publish', protect, adminOnly, validate({ params: publishTermsParamsSchema }), publishTerms);

export default router;
