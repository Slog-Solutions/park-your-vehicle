import * as posthogService from './posthog.service.js';
import { FastagSecurityEvent } from '../../models/FastagSecurityEvent.js';
import Booking from '../../models/Booking.js';
import { PaymentRecord } from '../../models/PaymentRecord.js';
import { logger } from '../../utils/logger.js';

export const getDashboardKPIs = async (req, res) => {
  try {
    const kpis = await posthogService.fetchDashboardKPIs();
    return res.json({ success: true, kpis });
  } catch (err) {
    logger.error('getDashboardKPIs error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
};

export const getSessionReplays = async (req, res) => {
  try {
    const replays = await posthogService.fetchSessionReplays();
    return res.json({ success: true, replays });
  } catch (err) {
    logger.error('getSessionReplays error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
};

export const getUserAnalytics = async (req, res) => {
  try {
    const growth = await posthogService.fetchUserGrowth();
    const cohorts = await posthogService.fetchCohorts();
    return res.json({ success: true, growth, cohorts });
  } catch (err) {
    logger.error('getUserAnalytics error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
};

export const getBookingAnalytics = async (req, res) => {
  try {
    const trends = await posthogService.fetchBookingTrends();
    const funnel = await posthogService.fetchFunnels();
    const latestBookings = await Booking.find({})
      .populate('user', 'name email')
      .sort({ createdAt: -1 })
      .limit(10)
      .lean();

    return res.json({ success: true, trends, funnel, latestBookings });
  } catch (err) {
    logger.error('getBookingAnalytics error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
};

export const getRevenueAnalytics = async (req, res) => {
  try {
    const trends = await posthogService.fetchRevenueTrends();
    const latestPayments = await PaymentRecord.find({})
      .populate('bookingId')
      .sort({ createdAt: -1 })
      .limit(10)
      .lean();

    return res.json({ success: true, trends, latestPayments });
  } catch (err) {
    logger.error('getRevenueAnalytics error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
};

export const getOccupancyAnalytics = async (req, res) => {
  try {
    const occupancyTrend = await posthogService.fetchOccupancyTrends();
    return res.json({ success: true, occupancyTrend });
  } catch (err) {
    logger.error('getOccupancyAnalytics error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
};

export const getFunnels = async (req, res) => {
  try {
    const funnel = await posthogService.fetchFunnels();
    return res.json({ success: true, funnel });
  } catch (err) {
    logger.error('getFunnels error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
};

export const getRetention = async (req, res) => {
  try {
    const retention = await posthogService.fetchRetention();
    return res.json({ success: true, retention });
  } catch (err) {
    logger.error('getRetention error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
};

export const getUserPaths = async (req, res) => {
  try {
    const paths = await posthogService.fetchUserPaths();
    return res.json({ success: true, paths });
  } catch (err) {
    logger.error('getUserPaths error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
};

export const getCohorts = async (req, res) => {
  try {
    const cohorts = await posthogService.fetchCohorts();
    return res.json({ success: true, cohorts });
  } catch (err) {
    logger.error('getCohorts error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
};

export const getSecurityAnalytics = async (req, res) => {
  try {
    const latestThreats = await FastagSecurityEvent.find({})
      .populate('bookingId')
      .sort({ createdAt: -1 })
      .limit(10)
      .lean();

    return res.json({ success: true, latestThreats });
  } catch (err) {
    logger.error('getSecurityAnalytics error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
};
