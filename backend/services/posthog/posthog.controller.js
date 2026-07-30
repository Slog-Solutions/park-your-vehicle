import * as posthogService from './posthog.service.js';
import { FastagSecurityEvent } from '../../models/FastagSecurityEvent.js';
import Booking from '../../models/Booking.js';
import { PaymentRecord } from '../../models/PaymentRecord.js';

export const getDashboardKPIs = async (req, res) => {
  try {
    const kpis = await posthogService.fetchDashboardKPIs();
    return res.json({ success: true, kpis });
  } catch (err) {
    console.error('getDashboardKPIs error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
};

export const getSessionReplays = async (req, res) => {
  try {
    const replays = await posthogService.fetchSessionReplays();
    return res.json({ success: true, replays });
  } catch (err) {
    console.error('getSessionReplays error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
};

export const getUserAnalytics = async (req, res) => {
  try {
    const growth = await posthogService.fetchUserGrowth();
    const cohorts = await posthogService.fetchCohorts();
    const { browserData, deviceData } = await posthogService.fetchBrowserAndDeviceAnalytics();
    return res.json({ success: true, growth, cohorts, browserData, deviceData });
  } catch (err) {
    console.error('getUserAnalytics error:', err);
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
    console.error('getBookingAnalytics error:', err);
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

    // Compute transaction channels distribution mathematically from PaymentRecord MongoDB collection
    const allPayments = await PaymentRecord.find({ status: 'captured' })
      .populate('bookingId')
      .lean();

    const counts = { razorpay: 0, fastag: 0, cash: 0 };
    allPayments.forEach(p => {
      const method = p.bookingId?.paymentMethod || 'razorpay';
      if (counts[method] !== undefined) {
        counts[method] += p.amount || 0;
      } else {
        counts.razorpay += p.amount || 0;
      }
    });

    const total = Object.values(counts).reduce((a, b) => a + b, 0);
    const channelBreakdown = total > 0 ? [
      { name: 'Razorpay Gateway', value: Number(((counts.razorpay / total) * 100).toFixed(1)) },
      { name: 'FASTag Auto-Debit', value: Number(((counts.fastag / total) * 100).toFixed(1)) },
      { name: 'Cash Payment at Desk', value: Number(((counts.cash / total) * 100).toFixed(1)) }
    ] : [
      { name: 'Razorpay Gateway', value: 0.0 },
      { name: 'FASTag Auto-Debit', value: 0.0 },
      { name: 'Cash Payment at Desk', value: 0.0 }
    ];

    return res.json({ success: true, trends, latestPayments, channelBreakdown });
  } catch (err) {
    console.error('getRevenueAnalytics error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
};

export const getOccupancyAnalytics = async (req, res) => {
  try {
    const occupancyTrend = await posthogService.fetchOccupancyTrends();
    return res.json({ success: true, occupancyTrend });
  } catch (err) {
    console.error('getOccupancyAnalytics error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
};

export const getFunnels = async (req, res) => {
  try {
    const funnel = await posthogService.fetchFunnels();
    return res.json({ success: true, funnel });
  } catch (err) {
    console.error('getFunnels error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
};

export const getRetention = async (req, res) => {
  try {
    const retention = await posthogService.fetchRetention();
    return res.json({ success: true, retention });
  } catch (err) {
    console.error('getRetention error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
};

export const getUserPaths = async (req, res) => {
  try {
    const paths = await posthogService.fetchUserPaths();
    return res.json({ success: true, paths });
  } catch (err) {
    console.error('getUserPaths error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
};

export const getCohorts = async (req, res) => {
  try {
    const cohorts = await posthogService.fetchCohorts();
    return res.json({ success: true, cohorts });
  } catch (err) {
    console.error('getCohorts error:', err);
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
    console.error('getSecurityAnalytics error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
};

export const getErrorAnalytics = async (req, res) => {
  try {
    const errorLogs = await posthogService.fetchErrorLogs();
    return res.json({ success: true, errorLogs });
  } catch (err) {
    console.error('getErrorAnalytics error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
};

export const getLiveEvents = async (req, res) => {
  try {
    const liveEvents = await posthogService.fetchLiveEvents();
    return res.json({ success: true, liveEvents });
  } catch (err) {
    console.error('getLiveEvents error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
};

export const getSearchAnalytics = async (req, res) => {
  try {
    const data = await posthogService.fetchSearchAnalytics();
    return res.json({ success: true, ...data });
  } catch (err) {
    console.error('getSearchAnalytics error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
};
