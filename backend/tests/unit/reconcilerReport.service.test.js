import { describe, it, expect, vi, beforeEach } from 'vitest';
import Booking from '../../models/Booking.js';
import { ReconcilerRun } from '../../models/ReconcilerRun.js';
import { ReconcilerEvent } from '../../models/ReconcilerEvent.js';
import {
  classifyRefundOrigin,
  getAdminRefundsAndReconciler,
} from '../../services/reconcilerReport.service.js';

describe('reconcilerReport.service.js', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  describe('classifyRefundOrigin', () => {
    it('classifies orphan reconciler refunds clearly', () => {
      const res = classifyRefundOrigin({
        refund: { reason: 'orphan_payment_reconciled' },
      });
      expect(res.source).toBe('reconciler');
      expect(res.sourceLabel).toBe('Auto-Reconciler');
      expect(res.reasonLabel).toBe('Orphan Payment Auto-Refunded');
    });

    it('classifies admin manual refunds with actor name', () => {
      const res = classifyRefundOrigin({
        refund: {
          reason: 'admin_refund',
          refundedBy: { name: 'Super Admin', role: 'superadmin' },
        },
        cancelReason: 'admin_refund',
      });
      expect(res.source).toBe('admin');
      expect(res.initiatorName).toBe('Super Admin');
      expect(res.initiatorRole).toBe('superadmin');
    });

    it('classifies late-capture webhook refunds and user cancellations', () => {
      expect(
        classifyRefundOrigin({ refund: { reason: 'slot_expired_before_payment' } }).source
      ).toBe('webhook_late_capture');
      expect(
        classifyRefundOrigin({ cancelReason: 'user_cancellation', user: { name: 'Asha' } }).source
      ).toBe('buyer');
    });
  });

  describe('getAdminRefundsAndReconciler', () => {
    it('returns organized refunds, deleted-booking orphan refunds, and reconciler events', async () => {
      const bookingAggregateSpy = vi
        .spyOn(Booking, 'aggregate')
        .mockResolvedValueOnce([
          {
            rows: [
              {
                _id: 'booking_ref_1',
                totalPrice: 200,
                paymentStatus: 'refunded',
                paymentMethod: 'razorpay',
                paymentId: 'pay_123',
                resolvedRefundAmount: 170,
                effectiveRefundStatus: 'processed',
                user: { _id: 'u1', name: 'Neha Patel', email: 'neha@test.com', phone: '9999999999' },
                parkingSpace: { _id: 'p1', title: 'Metro Plaza Lot', city: 'Jaipur' },
                refund: {
                  amount: 170,
                  percent: 85,
                  status: 'processed',
                  razorpayRefundId: 'rfnd_999',
                  reason: 'user_cancellation',
                  refundRequestedAt: new Date('2026-11-11T09:00:00Z'),
                  processedAt: new Date('2026-11-11T09:02:00Z'),
                },
              },
            ],
            totalCount: [{ count: 1 }],
          },
        ])
        .mockResolvedValueOnce([
          {
            totalRefundCases: 1,
            totalRefundAmount: 170,
            processedCount: 1,
            pendingCount: 0,
            failedCount: 0,
            reconcilerCount: 0,
            reconcilerAmount: 0,
          },
        ]);

      vi.spyOn(ReconcilerEvent, 'aggregate').mockResolvedValueOnce([
        {
          events: [
            {
              _id: 'ev_1',
              outcome: 'skipped',
              flow: 'qr',
              reasonCode: 'refund_already_initiated',
              reason: 'Skipped auto-refund because a refund was already initiated',
              occurrences: 3,
              lastOccurredAt: new Date('2026-11-11T09:55:00Z'),
            },
          ],
          totalCount: [{ count: 1 }],
          outcomeSummary: [{ _id: 'skipped', count: 1, totalOccurrences: 3, totalAmount: 0 }],
          deletedOrphanRefunds: [
            {
              _id: 'ev_del_1',
              outcome: 'refunded',
              reasonCode: 'orphan_payment_reconciled',
              reason: 'Auto-refunded ₹100.00 because original booking was deleted',
              razorpayPaymentId: 'pay_orphan_9',
              razorpayRefundId: 'rfnd_orphan_9',
              upiVpa: 'guest@ybl',
              amount: 100,
              refundStatus: 'pending',
              occurredAt: new Date('2026-11-11T09:50:00Z'),
              lastOccurredAt: new Date('2026-11-11T09:50:00Z'),
            },
          ],
        },
      ]);

      vi.spyOn(ReconcilerRun, 'find').mockReturnValue({
        sort: vi.fn().mockReturnValue({
          limit: vi.fn().mockReturnValue({
            populate: vi.fn().mockReturnValue({
              lean: vi.fn().mockResolvedValue([
                { _id: 'run_1', trigger: 'cron', status: 'completed', durationMs: 42 },
              ]),
            }),
          }),
        }),
      });

      const result = await getAdminRefundsAndReconciler({ refundPage: 1, refundLimit: 10 });

      expect(bookingAggregateSpy).toHaveBeenCalledTimes(2);
      expect(result.summary.totalRefundCases).toBe(2);
      expect(result.summary.totalRefundAmount).toBe(270);
      expect(result.summary.reconcilerCount).toBe(1);
      expect(result.summary.deletedOrphanCount).toBe(1);
      expect(result.refunds).toHaveLength(2);
      expect(result.refunds[0]).toMatchObject({
        bookingDeleted: true,
        source: 'reconciler',
        refundAmount: 100,
      });
      expect(result.refunds[1]).toMatchObject({
        bookingDeleted: false,
        source: 'buyer',
        refundAmount: 170,
        razorpayRefundId: 'rfnd_999',
      });
      expect(result.reconciler.events).toHaveLength(1);
      expect(result.reconciler.latestRun._id).toBe('run_1');
    });
  });
});

