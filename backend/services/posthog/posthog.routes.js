import express from 'express';
import {
  getDashboardKPIs,
  getSessionReplays,
  getUserAnalytics,
  getBookingAnalytics,
  getRevenueAnalytics,
  getOccupancyAnalytics,
  getFunnels,
  getRetention,
  getUserPaths,
  getCohorts,
  getSecurityAnalytics,
  getErrorAnalytics,
  getLiveEvents,
  getSearchAnalytics
} from './posthog.controller.js';

const router = express.Router();

router.get('/dashboard', getDashboardKPIs);
router.get('/users', getUserAnalytics);
router.get('/bookings', getBookingAnalytics);
router.get('/revenue', getRevenueAnalytics);
router.get('/payments', getRevenueAnalytics);
router.get('/occupancy', getOccupancyAnalytics);
router.get('/errors', getErrorAnalytics);
router.get('/funnels', getFunnels);
router.get('/retention', getRetention);
router.get('/paths', getUserPaths);
router.get('/cohorts', getCohorts);
router.get('/replays', getSessionReplays);
router.get('/security', getSecurityAnalytics);
router.get('/live', getLiveEvents);
router.get('/searches', getSearchAnalytics);

export default router;
