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
} from './posthog.controller.js';

const router = express.Router();

router.get('/dashboard', getDashboardKPIs);
router.get('/users', getUserAnalytics);
router.get('/bookings', getBookingAnalytics);
router.get('/revenue', getRevenueAnalytics);
router.get('/payments', getRevenueAnalytics);
router.get('/occupancy', getOccupancyAnalytics);
router.get('/errors', getDashboardKPIs); // Errors count is returned in general KPIs
router.get('/funnels', getFunnels);
router.get('/retention', getRetention);
router.get('/paths', getUserPaths);
router.get('/cohorts', getCohorts);
router.get('/replays', getSessionReplays);
router.get('/security', getSecurityAnalytics);

export default router;
