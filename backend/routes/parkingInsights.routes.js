/**
 * parkingInsights.routes.js
 * =========================
 * Endpoints for ML parking insights chatbot + model management:
 *   POST /api/parking-insights/ask          - Ask any parking analytics question
 *   GET  /api/parking-insights/parkings     - List all trained parkings
 *   GET  /api/parking-insights/health       - Check ML service & fallback readiness
 *   POST /api/parking-insights/sync-retrain - Sync MongoDB bookings & retrain all models
 */

import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { asyncHandler } from '../middlewares/error.middleware.js';
import { superAdminOnly } from '../middlewares/auth.js';
import {
  askParkingInsights,
  getTrainedParkings,
  syncAndTrainAllFromDb,
} from '../services/parkingInsightsChat.service.js';

const router = Router();

const insightsLimiter = rateLimit({
  windowMs: 2 * 60 * 1000,
  max: 30,
  keyGenerator: (req) => (req.user?._id || req.user?.id)?.toString() || req.ip,
  validate: { keyGeneratorIpFallback: false },
  message: { success: false, message: 'Too many requests. Please slow down.' },
});

router.post('/ask', insightsLimiter, asyncHandler(async (req, res) => {
  const { question, parkingName, contextParkingId, location } = req.body;

  if (!question?.trim()) {
    return res.status(400).json({ success: false, message: 'question is required' });
  }

  const result = await askParkingInsights(
    question.trim(),
    parkingName || null,
    contextParkingId || null,
    null,
    { location: location && typeof location.lat === 'number' && typeof location.lng === 'number' ? location : null }
  );

  return res.json({
    success: result.success !== false,
    schema_version: result.schema_version || 1,
    answer: result.answer,
    intent: result.intent,
    confidence: result.confidence,
    parking_id: result.parking_id,
    source: result.source || null,
    as_of: result.as_of || null,
    data: result.data || null,
    card: result.card || null,
    context: result.context || null,
    error: result.error || null,
    clarification: result.clarification || null,
  });
}));

router.get('/parkings', asyncHandler(async (_req, res) => {
  const parkings = getTrainedParkings();
  return res.json({ success: true, count: parkings.length, parkings });
}));

router.get('/health', asyncHandler(async (_req, res) => {
  const ML_URL = process.env.PARKING_ML_URL || 'http://localhost:5050';
  const trainedCount = getTrainedParkings().length;
  try {
    const r = await fetch(`${ML_URL}/health`, { signal: AbortSignal.timeout(2500) });
    const data = await r.json();
    return res.json({ success: true, mode: 'fastapi', mlService: data, trainedCount });
  } catch {
    return res.json({
      success: trainedCount > 0,
      mode: 'cli_fallback',
      trainedCount,
      message: 'FastAPI server on :5050 not running; CLI ML fallback is active.',
    });
  }
}));

router.post('/sync-retrain', superAdminOnly, asyncHandler(async (_req, res) => {
  const summary = await syncAndTrainAllFromDb();
  return res.json({ success: true, ...summary });
}));

export default router;
