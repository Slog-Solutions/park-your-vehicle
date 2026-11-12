import mongoose from 'mongoose';
import Booking from '../models/Booking.js';
import User from '../models/User.js';
import ParkingSpace from '../models/ParkingSpace.js';
import { ReconcilerRun } from '../models/ReconcilerRun.js';
import { ReconcilerEvent } from '../models/ReconcilerEvent.js';
import { escapeRegex } from '../utils/cryptoHelper.js';
import {
  REFUND_AMOUNT_EXPR,
  NET_CUSTOMER_PAID_EXPR,
} from '../helpers/refundAggregationExpr.helper.js';
import { getReconcilerState } from '../workers/orphanPaymentWorker.js';

const REASON_LABELS = {
  orphan_payment_reconciled: 'Orphan Payment Auto-Refunded',
  orphan_payment_already_refunded: 'Already Refunded on Razorpay (Synced)',
  slot_expired_before_payment: 'Slot Expired Before Payment Capture',
  admin_refund: 'Administrative Refund',
  user_cancellation: 'Customer Cancelled Booking',
  host_cancelled: 'Host / Seller Cancelled Booking',
  seller_cancellation: 'Seller Cancelled Booking',
  system: 'Partner / System Cancellation',
  refund_already_initiated: 'Skipped — Refund Already Initiated',
  non_refundable_booking: 'Skipped — Non-Refundable Policy',
  orphan_payment_rescued: 'Orphan Payment Rescued -> Paid',
  refund_api_error: 'Gateway Refund API Failed',
  gateway_fetch_error: 'Gateway Lookup Error',
  reconcile_processing_error: 'Reconciler Processing Error',
};

export function classifyRefundOrigin(doc) {
  const reasonCode = doc.refund?.reason || doc.financialBreakdown?.refundReason || doc.cancelReason || null;
  const refundedByUser =
    doc.refundedByUser ||
    (doc.refund?.refundedBy && typeof doc.refund.refundedBy === 'object' ? doc.refund.refundedBy : null);
  const actorRole = refundedByUser?.role || null;
  const actorName = refundedByUser?.name || null;

  if (reasonCode === 'orphan_payment_reconciled' || reasonCode === 'orphan_payment_already_refunded') {
    return {
      source: 'reconciler',
      sourceLabel: 'Auto-Reconciler',
      reasonCode,
      reasonLabel: REASON_LABELS[reasonCode],
      initiatorName: 'Orphan Payment Reconciler (Cron)',
      initiatorRole: 'system',
    };
  }
  if (reasonCode === 'slot_expired_before_payment') {
    return {
      source: 'webhook_late_capture',
      sourceLabel: 'Late-Capture Webhook',
      reasonCode,
      reasonLabel: REASON_LABELS[reasonCode],
      initiatorName: 'Payment Webhook Auto-Refund',
      initiatorRole: 'webhook',
    };
  }
  if (
    reasonCode === 'admin_refund' ||
    doc.cancelReason === 'admin_refund' ||
    actorRole === 'superadmin' ||
    actorRole === 'admin'
  ) {
    return {
      source: 'admin',
      sourceLabel: 'SuperAdmin / Admin',
      reasonCode: reasonCode || 'admin_refund',
      reasonLabel: REASON_LABELS[reasonCode] || 'Administrative Refund',
      initiatorName: actorName || 'SuperAdmin Console',
      initiatorRole: actorRole || 'superadmin',
    };
  }
  if (
    reasonCode === 'host_cancelled' ||
    reasonCode === 'seller_cancellation' ||
    doc.cancelReason === 'seller_cancellation' ||
    actorRole === 'seller' ||
    actorRole === 'operator'
  ) {
    return {
      source: 'seller',
      sourceLabel: 'Seller / Operator',
      reasonCode: reasonCode || 'host_cancelled',
      reasonLabel: REASON_LABELS[reasonCode] || 'Host / Seller Cancelled Booking',
      initiatorName: actorName || 'Parking Host / Operator',
      initiatorRole: actorRole || 'seller',
    };
  }
  if (reasonCode === 'user_cancellation' || doc.cancelReason === 'user_cancellation') {
    return {
      source: 'buyer',
      sourceLabel: 'Customer Cancellation',
      reasonCode: reasonCode || 'user_cancellation',
      reasonLabel: REASON_LABELS.user_cancellation,
      initiatorName: actorName || doc.user?.name || doc.customerName || 'Customer',
      initiatorRole: 'buyer',
    };
  }
  if (reasonCode === 'system' || doc.cancelReason === 'system') {
    return {
      source: 'partner',
      sourceLabel: 'Partner / System',
      reasonCode: reasonCode || 'system',
      reasonLabel: REASON_LABELS.system,
      initiatorName: actorName || 'Partner / System',
      initiatorRole: 'partner',
    };
  }
  if (doc.refund?.razorpayRefundId) {
    return {
      source: 'gateway',
      sourceLabel: 'Razorpay Webhook / Dashboard',
      reasonCode: reasonCode || 'gateway_refund_webhook',
      reasonLabel: REASON_LABELS[reasonCode] || 'Gateway Refund Webhook Sync',
      initiatorName: 'Razorpay Gateway',
      initiatorRole: 'gateway',
    };
  }
  return {
    source: 'other',
    sourceLabel: 'Platform Refund',
    reasonCode: reasonCode || 'booking_refund',
    reasonLabel: REASON_LABELS[reasonCode] || reasonCode || 'Booking Refund',
    initiatorName: actorName || 'System',
    initiatorRole: actorRole || 'system',
  };
}

function buildSourceMatchFilter(refundSource) {
  const autoReasons = [
    'orphan_payment_reconciled',
    'orphan_payment_already_refunded',
    'slot_expired_before_payment',
  ];
  switch (refundSource) {
    case 'reconciler':
      return {
        'refund.reason': {
          $in: ['orphan_payment_reconciled', 'orphan_payment_already_refunded'],
        },
      };
    case 'webhook_late_capture':
      return { 'refund.reason': 'slot_expired_before_payment' };
    case 'admin':
      return {
        $or: [
          { 'refund.reason': 'admin_refund' },
          { cancelReason: 'admin_refund', 'refund.reason': { $nin: autoReasons } },
        ],
      };
    case 'seller':
      return {
        $or: [
          { 'refund.reason': { $in: ['host_cancelled', 'seller_cancellation'] } },
          { cancelReason: 'seller_cancellation', 'refund.reason': { $nin: autoReasons } },
        ],
      };
    case 'buyer':
      return {
        'refund.reason': { $nin: autoReasons },
        $or: [
          { 'refund.reason': 'user_cancellation' },
          { cancelReason: 'user_cancellation' },
        ],
      };
    case 'partner':
      return {
        cancelReason: 'system',
        'refund.reason': { $nin: autoReasons },
      };
    case 'gateway':
      return {
        'refund.razorpayRefundId': { $nin: [null, ''] },
        $or: [
          { 'refund.reason': null },
          { 'refund.reason': '' },
          { 'refund.reason': { $exists: false } },
        ],
      };
    default:
      return null;
  }
}

function buildDateBounds(startDate, endDate) {
  if (!startDate && !endDate) return null;
  const range = {};
  if (startDate) {
    const start = new Date(startDate);
    if (!Number.isNaN(start.getTime())) range.$gte = start;
  }
  if (endDate) {
    const end = new Date(endDate);
    if (!Number.isNaN(end.getTime())) {
      end.setHours(23, 59, 59, 999);
      range.$lte = end;
    }
  }
  return Object.keys(range).length > 0 ? range : null;
}

export async function getAdminRefundsAndReconciler({
  refundPage = 1,
  refundLimit = 10,
  eventPage = 1,
  eventLimit = 15,
  refundStatus = 'all',
  refundSource = 'all',
  reconcilerOutcome = 'all',
  search = '',
  parkingSpaceId = '',
  userId = '',
  startDate = '',
  endDate = '',
} = {}) {
  const safeRefundPage = Math.max(1, Number(refundPage) || 1);
  const safeRefundLimit = Math.min(50, Math.max(1, Number(refundLimit) || 10));
  const safeEventPage = Math.max(1, Number(eventPage) || 1);
  const safeEventLimit = Math.min(50, Math.max(1, Number(eventLimit) || 15));
  const refundSkip = (safeRefundPage - 1) * safeRefundLimit;
  const eventSkip = (safeEventPage - 1) * safeEventLimit;

  const baseRefundPresenceFilter = {
    $or: [
      { paymentStatus: 'refunded' },
      { 'refund.status': { $in: ['pending', 'processed', 'failed'] } },
      { 'refund.razorpayRefundId': { $nin: [null, ''] } },
      { 'refund.amount': { $gt: 0 } },
      { 'financialBreakdown.refundAmount': { $gt: 0 } },
    ],
  };

  const scopeConditions = [];
  if (parkingSpaceId && mongoose.Types.ObjectId.isValid(parkingSpaceId)) {
    scopeConditions.push({ parkingSpace: new mongoose.Types.ObjectId(parkingSpaceId) });
  }
  if (userId && mongoose.Types.ObjectId.isValid(userId)) {
    scopeConditions.push({ user: new mongoose.Types.ObjectId(userId) });
  }

  const dateRange = buildDateBounds(startDate, endDate);
  const trimmedSearch = String(search || '').trim();
  const safeRegex = trimmedSearch ? escapeRegex(trimmedSearch) : null;

  let matchingUserIds = [];
  let matchingParkingIds = [];
  if (safeRegex) {
    [matchingUserIds, matchingParkingIds] = await Promise.all([
      User.find({
        $or: [
          { name: { $regex: safeRegex, $options: 'i' } },
          { email: { $regex: safeRegex, $options: 'i' } },
          { phone: { $regex: safeRegex, $options: 'i' } },
        ],
      }).distinct('_id'),
      ParkingSpace.find({
        $or: [
          { title: { $regex: safeRegex, $options: 'i' } },
          { address: { $regex: safeRegex, $options: 'i' } },
          { city: { $regex: safeRegex, $options: 'i' } },
        ],
      }).distinct('_id'),
    ]);

    const searchOr = [
      { paymentId: { $regex: safeRegex, $options: 'i' } },
      { orderId: { $regex: safeRegex, $options: 'i' } },
      { 'refund.razorpayRefundId': { $regex: safeRegex, $options: 'i' } },
      { 'refund.reason': { $regex: safeRegex, $options: 'i' } },
      { 'refund.message': { $regex: safeRegex, $options: 'i' } },
      { cancelReason: { $regex: safeRegex, $options: 'i' } },
      { customerName: { $regex: safeRegex, $options: 'i' } },
      { contactNumber: { $regex: safeRegex, $options: 'i' } },
      { razorpayUpiVpa: { $regex: safeRegex, $options: 'i' } },
      { vehicleNumber: { $regex: safeRegex, $options: 'i' } },
      ...(matchingUserIds.length > 0 ? [{ user: { $in: matchingUserIds } }] : []),
      ...(matchingParkingIds.length > 0 ? [{ parkingSpace: { $in: matchingParkingIds } }] : []),
    ];
    if (/^[0-9a-fA-F]{24}$/.test(trimmedSearch)) {
      searchOr.push({ _id: new mongoose.Types.ObjectId(trimmedSearch) });
    } else if (/^[0-9a-fA-F]{3,23}$/.test(trimmedSearch.replace(/^#/, ''))) {
      searchOr.push({
        $expr: {
          $regexMatch: {
            input: { $toString: '$_id' },
            regex: trimmedSearch.replace(/^#/, ''),
            options: 'i',
          },
        },
      });
    }
    scopeConditions.push({ $or: searchOr });
  }

  // Filter specific to Refund table tabs (status & source pills)
  const listOnlyConditions = [];
  if (refundStatus && refundStatus !== 'all') {
    if (refundStatus === 'processed') {
      listOnlyConditions.push({
        $or: [
          { 'refund.status': 'processed' },
          {
            paymentStatus: 'refunded',
            'refund.status': { $nin: ['pending', 'failed'] },
          },
        ],
      });
    } else {
      listOnlyConditions.push({ 'refund.status': refundStatus });
    }
  }

  const sourceMatch = buildSourceMatchFilter(refundSource);
  if (sourceMatch) listOnlyConditions.push(sourceMatch);

  const summaryMatch = {
    $and: [baseRefundPresenceFilter, ...scopeConditions],
  };

  const refundSortDateExpr = {
    $ifNull: [
      '$refund.refundRequestedAt',
      { $ifNull: ['$cancelledAt', '$createdAt'] },
    ],
  };

  // Reconciler events filter
  const eventConditions = [];
  if (parkingSpaceId && mongoose.Types.ObjectId.isValid(parkingSpaceId)) {
    eventConditions.push({ parkingSpaceId: new mongoose.Types.ObjectId(parkingSpaceId) });
  }
  if (userId && mongoose.Types.ObjectId.isValid(userId)) {
    eventConditions.push({ userId: new mongoose.Types.ObjectId(userId) });
  }
  if (dateRange) {
    eventConditions.push({ lastOccurredAt: dateRange });
  }
  if (safeRegex) {
    const evSearch = [
      { customerName: { $regex: safeRegex, $options: 'i' } },
      { customerEmail: { $regex: safeRegex, $options: 'i' } },
      { customerPhone: { $regex: safeRegex, $options: 'i' } },
      { upiVpa: { $regex: safeRegex, $options: 'i' } },
      { parkingSpaceTitle: { $regex: safeRegex, $options: 'i' } },
      { reason: { $regex: safeRegex, $options: 'i' } },
      { reasonCode: { $regex: safeRegex, $options: 'i' } },
      { razorpayPaymentId: { $regex: safeRegex, $options: 'i' } },
      { razorpayOrderId: { $regex: safeRegex, $options: 'i' } },
      { razorpayQrId: { $regex: safeRegex, $options: 'i' } },
      { razorpayRefundId: { $regex: safeRegex, $options: 'i' } },
    ];
    if (/^[0-9a-fA-F]{24}$/.test(trimmedSearch)) {
      evSearch.push({ bookingId: new mongoose.Types.ObjectId(trimmedSearch) });
    }
    eventConditions.push({ $or: evSearch });
  }

  const eventSummaryMatch = eventConditions.length > 0 ? { $and: eventConditions } : {};
  const eventListMatch =
    reconcilerOutcome && reconcilerOutcome !== 'all'
      ? { $and: [...eventConditions, { outcome: reconcilerOutcome }] }
      : eventSummaryMatch;

  const listMatchStages = [{ $match: summaryMatch }];
  if (listOnlyConditions.length > 0) {
    listMatchStages.push({ $match: { $and: listOnlyConditions } });
  }

  const [
    [bookingFacet],
    deletedBookingOrphanRefunds,
    [eventFacet],
    recentRuns,
  ] = await Promise.all([
    Booking.aggregate([
      ...listMatchStages,
      {
        $addFields: {
          effectiveRefundAt: refundSortDateExpr,
          resolvedRefundAmount: { $round: [REFUND_AMOUNT_EXPR, 2] },
          netCustomerPaid: { $round: [NET_CUSTOMER_PAID_EXPR, 2] },
          effectiveRefundStatus: {
            $ifNull: [
              '$refund.status',
              {
                $cond: [{ $eq: ['$paymentStatus', 'refunded'] }, 'processed', 'pending'],
              },
            ],
          },
          isReconcilerRefund: {
            $in: [
              '$refund.reason',
              ['orphan_payment_reconciled', 'orphan_payment_already_refunded'],
            ],
          },
        },
      },
      ...(dateRange ? [{ $match: { effectiveRefundAt: dateRange } }] : []),
      {
        $facet: {
          rows: [
            { $sort: { effectiveRefundAt: -1, createdAt: -1 } },
            { $skip: refundSkip },
            { $limit: safeRefundLimit },
            {
              $lookup: {
                from: User.collection.name,
                let: { uid: '$user' },
                pipeline: [
                  { $match: { $expr: { $eq: ['$_id', '$$uid'] } } },
                  { $project: { name: 1, email: 1, phone: 1 } },
                ],
                as: 'user',
              },
            },
            { $unwind: { path: '$user', preserveNullAndEmptyArrays: true } },
            {
              $lookup: {
                from: User.collection.name,
                let: { actorId: '$refund.refundedBy' },
                pipeline: [
                  { $match: { $expr: { $eq: ['$_id', '$$actorId'] } } },
                  { $project: { name: 1, email: 1, role: 1 } },
                ],
                as: 'refundedByUser',
              },
            },
            { $unwind: { path: '$refundedByUser', preserveNullAndEmptyArrays: true } },
            {
              $lookup: {
                from: ParkingSpace.collection.name,
                let: { psId: '$parkingSpace' },
                pipeline: [
                  { $match: { $expr: { $eq: ['$_id', '$$psId'] } } },
                  {
                    $project: {
                      title: 1,
                      address: 1,
                      city: 1,
                      parkingId: 1,
                      owner: 1,
                    },
                  },
                ],
                as: 'parkingSpace',
              },
            },
            { $unwind: { path: '$parkingSpace', preserveNullAndEmptyArrays: true } },
          ],
          totalCount: [{ $count: 'count' }],
        },
      },
    ]),

    // Also compute global refund KPIs across scope (independent of status/source filter pills)
    Booking.aggregate([
      { $match: summaryMatch },
      {
        $addFields: {
          effectiveRefundAt: refundSortDateExpr,
          resolvedRefundAmount: { $round: [REFUND_AMOUNT_EXPR, 2] },
          effectiveRefundStatus: {
            $ifNull: [
              '$refund.status',
              {
                $cond: [{ $eq: ['$paymentStatus', 'refunded'] }, 'processed', 'pending'],
              },
            ],
          },
          isReconcilerRefund: {
            $in: [
              '$refund.reason',
              ['orphan_payment_reconciled', 'orphan_payment_already_refunded'],
            ],
          },
        },
      },
      ...(dateRange ? [{ $match: { effectiveRefundAt: dateRange } }] : []),
      {
        $group: {
          _id: null,
          totalRefundCases: { $sum: 1 },
          totalRefundAmount: { $sum: '$resolvedRefundAmount' },
          processedCount: {
            $sum: { $cond: [{ $eq: ['$effectiveRefundStatus', 'processed'] }, 1, 0] },
          },
          pendingCount: {
            $sum: { $cond: [{ $eq: ['$effectiveRefundStatus', 'pending'] }, 1, 0] },
          },
          failedCount: {
            $sum: { $cond: [{ $eq: ['$effectiveRefundStatus', 'failed'] }, 1, 0] },
          },
          reconcilerCount: { $sum: { $cond: ['$isReconcilerRefund', 1, 0] } },
          reconcilerAmount: {
            $sum: { $cond: ['$isReconcilerRefund', '$resolvedRefundAmount', 0] },
          },
        },
      },
    ]),

    ReconcilerEvent.aggregate([
      {
        $facet: {
          events: [
            { $match: eventListMatch },
            { $sort: { lastOccurredAt: -1 } },
            { $skip: eventSkip },
            { $limit: safeEventLimit },
          ],
          totalCount: [
            { $match: eventListMatch },
            { $count: 'count' },
          ],
          outcomeSummary: [
            { $match: eventSummaryMatch },
            {
              $group: {
                _id: '$outcome',
                count: { $sum: 1 },
                totalOccurrences: { $sum: '$occurrences' },
                totalAmount: { $sum: '$amount' },
              },
            },
          ],
          // Deleted-booking orphan refunds have no Booking doc, so surface them too.
          deletedOrphanRefunds: [
            {
              $match: {
                ...eventSummaryMatch,
                outcome: 'refunded',
              },
            },
            {
              $lookup: {
                from: Booking.collection.name,
                localField: 'bookingId',
                foreignField: '_id',
                as: 'bookingDocs',
              },
            },
            { $match: { bookingDocs: { $size: 0 } } },
            { $sort: { lastOccurredAt: -1 } },
            { $limit: 50 },
          ],
        },
      },
    ]),

    ReconcilerRun.find({})
      .sort({ startedAt: -1 })
      .limit(10)
      .populate('triggeredBy', 'name email role')
      .lean(),
  ]);

  const rawRows = bookingFacet?.rows || [];
  const totalRefundBookings = bookingFacet?.totalCount?.[0]?.count || 0;
  const kpiRow = deletedBookingOrphanRefunds?.[0] || {};
  const deletedOrphans = eventFacet?.deletedOrphanRefunds || [];

  const formattedBookingRefunds = rawRows.map((b) => {
    const origin = classifyRefundOrigin(b);
    const refundAmount = Number(b.resolvedRefundAmount ?? b.refund?.amount ?? 0);
    const totalPaid = Number(b.financialBreakdown?.customerPaid ?? b.totalPrice ?? 0);
    const refundPercent =
      b.refund?.percent ??
      b.financialBreakdown?.refundPercent ??
      (totalPaid > 0 ? Math.round((refundAmount / totalPaid) * 100) : 0);

    return {
      _id: String(b._id),
      bookingDeleted: false,
      bookingId: String(b._id),
      razorpayPaymentId: b.paymentId || b.razorpay_payment_id || null,
      razorpayOrderId: b.orderId || b.razorpay_order_id || null,
      razorpayRefundId: b.refund?.razorpayRefundId || null,
      recipient: {
        userId: b.user?._id ? String(b.user._id) : null,
        name: b.user?.name || b.customerName || 'Guest Customer',
        email: b.user?.email || null,
        phone: b.user?.phone || b.contactNumber || null,
        upiVpa: b.razorpayUpiVpa || null,
        method: b.razorpayMethod || b.paymentMethod || 'online',
      },
      parkingSpace: b.parkingSpace
        ? {
            _id: String(b.parkingSpace._id),
            title: b.parkingSpace.title,
            city: b.parkingSpace.city || null,
            parkingId: b.parkingSpace.parkingId || null,
          }
        : null,
      totalPaid,
      refundAmount,
      refundPercent,
      retainedAmount: Math.max(0, Number((totalPaid - refundAmount).toFixed(2))),
      refundStatus: b.effectiveRefundStatus || (b.paymentStatus === 'refunded' ? 'processed' : 'pending'),
      ...origin,
      reasonMessage:
        b.refund?.message ||
        (b.cancelReason && b.cancelReason !== origin.reasonCode ? b.cancelReason : null) ||
        origin.reasonLabel,
      cancelReason: b.cancelReason || null,
      requestedAt: b.refund?.refundRequestedAt || b.cancelledAt || b.createdAt,
      processedAt: b.refund?.processedAt || null,
      cancelledAt: b.cancelledAt || null,
      rawBooking: b,
    };
  });

  // Include deleted-booking orphan refunds (reconciler refunds whose booking doc was deleted) on page 1 when matching filter
  const matchingDeletedOrphans = deletedOrphans
    .filter((ev) => {
      if (refundSource !== 'all' && refundSource !== 'reconciler') return false;
      const st = ev.refundStatus || 'processed';
      if (refundStatus !== 'all' && refundStatus !== st) return false;
      return true;
    })
    .map((ev) => ({
      _id: `reconciler_${ev._id}`,
      bookingDeleted: true,
      bookingId: ev.bookingId ? String(ev.bookingId) : null,
      razorpayPaymentId: ev.razorpayPaymentId || null,
      razorpayOrderId: ev.razorpayOrderId || null,
      razorpayRefundId: ev.razorpayRefundId || null,
      recipient: {
        userId: ev.userId ? String(ev.userId) : null,
        name: ev.customerName || ev.upiVpa || ev.customerEmail || ev.customerPhone || 'Orphan Payment Customer',
        email: ev.customerEmail || null,
        phone: ev.customerPhone || null,
        upiVpa: ev.upiVpa || null,
        method: ev.upiVpa ? 'upi' : 'razorpay',
      },
      parkingSpace: ev.parkingSpaceTitle
        ? {
            _id: ev.parkingSpaceId ? String(ev.parkingSpaceId) : '',
            title: ev.parkingSpaceTitle,
            city: null,
          }
        : null,
      totalPaid: Number(ev.amount || 0),
      refundAmount: Number(ev.amount || 0),
      refundPercent: 100,
      retainedAmount: 0,
      refundStatus: ev.refundStatus || 'pending',
      source: 'reconciler',
      sourceLabel: 'Auto-Reconciler (Booking Deleted)',
      reasonCode: ev.reasonCode,
      reasonLabel: REASON_LABELS[ev.reasonCode] || ev.reasonCode,
      initiatorName: 'Orphan Payment Reconciler (Cron)',
      initiatorRole: 'system',
      reasonMessage: ev.reason,
      cancelReason: 'booking_deleted_or_missing',
      requestedAt: ev.occurredAt,
      processedAt: ev.refundStatus === 'processed' ? ev.lastOccurredAt : null,
      cancelledAt: null,
      rawBooking: null,
    }));

  const combinedRefunds =
    safeRefundPage === 1 && matchingDeletedOrphans.length > 0
      ? [...matchingDeletedOrphans, ...formattedBookingRefunds].sort(
          (a, b) => new Date(b.requestedAt).getTime() - new Date(a.requestedAt).getTime()
        )
      : formattedBookingRefunds;

  const outcomeCounts = { all: 0, refunded: 0, rescued: 0, skipped: 0, failed: 0 };
  for (const row of eventFacet?.outcomeSummary || []) {
    if (row._id in outcomeCounts) {
      outcomeCounts[row._id] = row.count;
      outcomeCounts.all += row.count;
    }
  }

  const deletedOrphanAmount = deletedOrphans.reduce((acc, ev) => acc + Number(ev.amount || 0), 0);
  const deletedOrphanProcessed = deletedOrphans.filter((ev) => ev.refundStatus === 'processed').length;
  const deletedOrphanPending = deletedOrphans.filter((ev) => (ev.refundStatus || 'pending') === 'pending').length;

  const totalEvents = eventFacet?.totalCount?.[0]?.count || 0;
  const workerState = getReconcilerState();

  return {
    summary: {
      totalRefundCases: (kpiRow.totalRefundCases || 0) + deletedOrphans.length,
      totalRefundAmount: Number(((kpiRow.totalRefundAmount || 0) + deletedOrphanAmount).toFixed(2)),
      processedCount: (kpiRow.processedCount || 0) + deletedOrphanProcessed,
      pendingCount: (kpiRow.pendingCount || 0) + deletedOrphanPending,
      failedCount: kpiRow.failedCount || 0,
      reconcilerCount: (kpiRow.reconcilerCount || 0) + deletedOrphans.length,
      reconcilerAmount: Number(((kpiRow.reconcilerAmount || 0) + deletedOrphanAmount).toFixed(2)),
      deletedOrphanCount: deletedOrphans.length,
    },
    refunds: combinedRefunds,
    refundPagination: {
      page: safeRefundPage,
      limit: safeRefundLimit,
      totalRecords: totalRefundBookings + matchingDeletedOrphans.length,
      totalPages: Math.max(1, Math.ceil((totalRefundBookings + matchingDeletedOrphans.length) / safeRefundLimit)),
    },
    reconciler: {
      workerState,
      latestRun: recentRuns[0] || workerState.lastRun || null,
      recentRuns,
      outcomeCounts,
      events: eventFacet?.events || [],
      eventPagination: {
        page: safeEventPage,
        limit: safeEventLimit,
        totalRecords: totalEvents,
        totalPages: Math.max(1, Math.ceil(totalEvents / safeEventLimit)),
      },
    },
  };
}
