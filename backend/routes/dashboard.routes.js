/**
 * @openapi
 * tags:
 *   - name: Dashboard
 *     description: Provider dashboard analytics
 *
 * /api/dashboard/provider-stats:
 *   get:
 *     tags: [Dashboard]
 *     security:
 *       - bearerAuth: []
 *     summary: Get booking and earning statistics
 */


import express from 'express';
import { protect } from '../middlewares/auth.js';
import { getProviderStats, getProviderSpaceStats } from '../controllers/dashboard.controller.js';

const router = express.Router();

// Get provider dashboard statistics
router.get('/provider-stats', protect, getProviderStats);

// Get stats for a selected parking space by ID
router.get('/provider-stats/:spaceId', protect, getProviderSpaceStats);

export default router;
