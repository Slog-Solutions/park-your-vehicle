/**
 * @openapi
 * tags:
 *   - name: Stats
 *
 * /api/stats/me:
 *   get:
 *     tags: [Stats]
 *     security:
 *       - bearerAuth: []
 *     summary: Get stats for the logged-in user
 */


// server/routes/stats.js
import express from 'express';
import { getMyStats } from '../controllers/stats.controller.js';
import { protect } from '../middlewares/auth.js';

const router = express.Router();

// GET /api/stats/me  -> returns aggregated stats for current user
router.get('/me', protect, getMyStats);

export default router;
