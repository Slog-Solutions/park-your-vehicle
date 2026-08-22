// backend/routes/debugPerformance.routes.js
//
// Part 12 — DEV-only performance debug endpoints. Mounted in index.js ONLY
// when PERF_CONFIG.debugRoutesEnabled is true, which is itself hard-gated to
// non-production (instrumentation/config.js). This file also double-checks
// on every request as defense in depth, in case it's ever mounted
// unconditionally by mistake.

import express from 'express';
import { PERF_CONFIG } from '../instrumentation/config.js';
import {
  getEndpointSummary,
  getSlowQueries,
  getN1Findings,
  getLargeResults,
  getLargeResponses,
  getTopSlowQueryShapes,
  resetAll,
} from '../instrumentation/collector.js';
import { getEventLoopSnapshot, getProcessSnapshot, getPoolSnapshot } from '../instrumentation/systemMetrics.js';

const router = express.Router();

router.use((req, res, next) => {
  if (PERF_CONFIG.isProduction) {
    return res.status(404).json({ message: 'Not found' });
  }
  next();
});

router.get('/', (req, res) => {
  res.json({
    generatedAt: new Date().toISOString(),
    config: {
      slowQueryMs: PERF_CONFIG.slowQueryMs,
      excessiveQueryCount: PERF_CONFIG.excessiveQueryCount,
    },
    endpoints: getEndpointSummary(),
    system: {
      eventLoopLag: getEventLoopSnapshot(),
      process: getProcessSnapshot(),
      mongoPool: getPoolSnapshot(),
    },
  });
});

router.get('/endpoints', (req, res) => {
  res.json({ generatedAt: new Date().toISOString(), endpoints: getEndpointSummary() });
});

router.get('/slow-queries', (req, res) => {
  res.json({ generatedAt: new Date().toISOString(), threshold: PERF_CONFIG.slowQueryMs, slowQueries: getSlowQueries() });
});

router.get('/n1', (req, res) => {
  res.json({ generatedAt: new Date().toISOString(), findings: getN1Findings() });
});

router.get('/large-results', (req, res) => {
  res.json({
    generatedAt: new Date().toISOString(),
    largeResults: getLargeResults(),
    largeResponses: getLargeResponses(),
  });
});

router.get('/query-shapes', (req, res) => {
  const n = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 10));
  res.json({ generatedAt: new Date().toISOString(), topSlowest: getTopSlowQueryShapes(n) });
});

router.get('/system', (req, res) => {
  res.json({
    generatedAt: new Date().toISOString(),
    eventLoopLag: getEventLoopSnapshot(),
    process: getProcessSnapshot(),
    mongoPool: getPoolSnapshot(),
  });
});

router.post('/reset', (req, res) => {
  resetAll();
  res.json({ ok: true, message: 'Performance collector reset' });
});
// Also accept GET for reset, purely for convenience when poking at it from a browser.
router.get('/reset', (req, res) => {
  resetAll();
  res.json({ ok: true, message: 'Performance collector reset' });
});

export default router;
