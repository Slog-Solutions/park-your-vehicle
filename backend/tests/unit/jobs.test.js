// backend/tests/unit/jobs.test.js
import { describe, it, expect, vi, beforeEach } from 'vitest';
import mongoose from 'mongoose';
import cron from 'node-cron';
import { startBbpsSyncCron } from '../../jobs/bbpsSync.job.js';
import { startRechargeSyncCron } from '../../jobs/rechargeSync.job.js';
import { startBookingReminderCron } from '../../jobs/bookingReminder.job.js';
import supportNotificationQueue from '../../jobs/supportNotification.queue.js';
import * as jobsIndex from '../../jobs/index.js';
import Booking from '../../models/Booking.js';
import RevenueConfig from '../../models/RevenueConfig.js';
import BbpsBiller from '../../models/BbpsBiller.js';
import RechargeOperator from '../../models/RechargeOperator.js';
import UserToken from '../../models/UserToken.js';

describe('Jobs Test Suite', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('should register BBPS sync cron jobs with node-cron', () => {
    const scheduleSpy = vi.spyOn(cron, 'schedule').mockReturnValue({});
    startBbpsSyncCron();

    expect(scheduleSpy).toHaveBeenCalledWith('0 2 * * 0', expect.any(Function));
    expect(scheduleSpy).toHaveBeenCalledWith('0 3 * * *', expect.any(Function));
  });

  it('should register Recharge sync cron jobs with node-cron', () => {
    const scheduleSpy = vi.spyOn(cron, 'schedule').mockReturnValue({});
    startRechargeSyncCron();

    expect(scheduleSpy).toHaveBeenCalledWith('0 3 * * 0', expect.any(Function));
    expect(scheduleSpy).toHaveBeenCalledWith('0 4 * * *', expect.any(Function));
    expect(scheduleSpy).toHaveBeenCalledWith('30 4 * * *', expect.any(Function));
  });

  it('should register booking reminder check with node-cron', () => {
    const scheduleSpy = vi.spyOn(cron, 'schedule').mockReturnValue({});
    startBookingReminderCron();

    expect(scheduleSpy).toHaveBeenCalledWith('* * * * *', expect.any(Function));
  });

  it('should handle supportNotificationQueue.add gracefully when Redis is unconfigured', async () => {
    await expect(
      supportNotificationQueue.add('send_push', { userId: '123' })
    ).resolves.not.toThrow();
  });

  it('should export all public cron functions in jobs/index.js', () => {
    expect(jobsIndex.startBookingReminderCron).toBeDefined();
    expect(jobsIndex.startBbpsSyncCron).toBeDefined();
    expect(jobsIndex.startRechargeSyncCron).toBeDefined();
    expect(jobsIndex.sendNotificationToUser).toBeDefined();
  });

  it('should execute booking reminder cron callback without errors', async () => {
    let callback;
    vi.spyOn(cron, 'schedule').mockImplementation((schedule, cb) => {
      callback = cb;
      return {};
    });
    vi.spyOn(RevenueConfig, 'findOne').mockResolvedValue(null);
    vi.spyOn(UserToken, 'find').mockReturnValue({
      select: vi.fn().mockResolvedValue([]),
    });
    vi.spyOn(Booking, 'find').mockReturnValue({
      populate: vi.fn().mockResolvedValue([]),
    });

    startBookingReminderCron();
    expect(callback).toBeDefined();

    await expect(callback()).resolves.not.toThrow();
  });

  it('should execute BBPS cron callbacks', async () => {
    const callbacks = [];
    vi.spyOn(cron, 'schedule').mockImplementation((schedule, cb) => {
      callbacks.push(cb);
      return {};
    });
    vi.spyOn(BbpsBiller, 'find').mockReturnValue({
      limit: vi.fn().mockReturnValue({ lean: vi.fn().mockResolvedValue([]) }),
    });

    startBbpsSyncCron();
    for (const cb of callbacks) {
      await expect(cb()).resolves.not.toThrow();
    }
  });

  it('should execute Recharge cron callbacks', async () => {
    const callbacks = [];
    vi.spyOn(cron, 'schedule').mockImplementation((schedule, cb) => {
      callbacks.push(cb);
      return {};
    });
    vi.spyOn(RechargeOperator, 'find').mockReturnValue({
      lean: vi.fn().mockResolvedValue([]),
    });

    startRechargeSyncCron();
    for (const cb of callbacks) {
      await expect(cb()).resolves.not.toThrow();
    }
  });

  it('should process booking reminder cron lifecycle steps for passes, reminders, cancellations and overdue states', async () => {
    let callback;
    vi.spyOn(cron, 'schedule').mockImplementation((schedule, cb) => {
      callback = cb;
      return {};
    });

    const now = new Date();
    const userId = new mongoose.Types.ObjectId();
    const mockBookings = [
      // 1. Pass activation
      {
        _id: 'pass_act_1',
        isPass: true,
        status: 'accepted',
        paymentStatus: 'paid',
        startTime: new Date(now.getTime() - 60000),
        endTime: new Date(now.getTime() + 86400000),
        passEnd: new Date(now.getTime() + 86400000),
        user: { _id: userId, name: 'Alice', email: 'alice@test.com' },
        save: vi.fn().mockResolvedValue(true),
      },
      // 2. Pass completion
      {
        _id: 'pass_comp_1',
        isPass: true,
        status: 'active',
        paymentStatus: 'paid',
        startTime: new Date(now.getTime() - 86400000),
        endTime: new Date(now.getTime() - 60000),
        passEnd: new Date(now.getTime() - 60000),
        user: { _id: userId, name: 'Alice', email: 'alice@test.com' },
        save: vi.fn().mockResolvedValue(true),
      },
      // 3. Check-in reminder
      {
        _id: 'checkin_rem_1',
        status: 'accepted',
        checkinReminderSent: false,
        startTime: new Date(now.getTime() + 4 * 60000),
        endTime: new Date(now.getTime() + 64 * 60000),
        user: { _id: userId, name: 'Alice', email: 'alice@test.com' },
        save: vi.fn().mockResolvedValue(true),
      },
      // 4. Pending payment timeout
      {
        _id: 'pending_timeout_1',
        paymentStatus: 'pending',
        status: 'pending',
        startTime: new Date(now.getTime() + 60000),
        endTime: new Date(now.getTime() + 3600000),
        createdAt: new Date(now.getTime() - 30 * 60000),
        user: { _id: userId, name: 'Alice', email: 'alice@test.com' },
        save: vi.fn().mockResolvedValue(true),
      },
      // 5. Auto cancel no show
      {
        _id: 'no_show_1',
        paymentStatus: 'paid',
        status: 'accepted',
        startedAt: null,
        startTime: new Date(now.getTime() - 120 * 60000),
        endTime: new Date(now.getTime() - 10 * 60000),
        user: { _id: userId, name: 'Bob', email: 'bob@test.com' },
        save: vi.fn().mockResolvedValue(true),
      },
      // 6. Checkout reminder
      {
        _id: 'checkout_rem_1',
        paymentStatus: 'paid',
        status: 'active',
        checkoutReminderSent: false,
        startTime: new Date(now.getTime() - 60 * 60000),
        endTime: new Date(now.getTime() + 29 * 60000),
        user: { _id: userId, name: 'Charlie', email: 'charlie@test.com' },
        save: vi.fn().mockResolvedValue(true),
      },
      // 7. Mark overdue
      {
        _id: 'overdue_1',
        paymentStatus: 'paid',
        status: 'active',
        overdueFinePaid: false,
        startTime: new Date(now.getTime() - 120 * 60000),
        endTime: new Date(now.getTime() - 15 * 60000),
        user: { _id: userId, name: 'David', email: 'david@test.com' },
        save: vi.fn().mockResolvedValue(true),
      },
    ];

    vi.spyOn(RevenueConfig, 'findOne').mockResolvedValue(null);
    vi.spyOn(UserToken, 'find').mockReturnValue({
      select: vi.fn().mockResolvedValue([]),
    });
    vi.spyOn(Booking, 'find').mockReturnValue({
      populate: vi.fn().mockResolvedValue(mockBookings),
    });
    vi.spyOn(Booking, 'findById').mockImplementation((id) => {
      const b = mockBookings.find((item) => item._id === id);
      return {
        populate: vi.fn().mockReturnValue({
          populate: vi.fn().mockResolvedValue(b),
        }),
        status: b?.status,
        overdueFinePaid: b?.overdueFinePaid,
        save: vi.fn().mockResolvedValue(true),
      };
    });
    vi.spyOn(Booking, 'findOneAndUpdate').mockResolvedValue({ _id: 'pending_timeout_1' });

    startBookingReminderCron();
    await callback();

    expect(mockBookings[0].status).toBe('active');
    expect(mockBookings[1].status).toBe('completed');
    expect(mockBookings[2].checkinReminderSent).toBe(true);
    expect(mockBookings[4].status).toBe('cancelled');
    expect(mockBookings[5].checkoutReminderSent).toBe(true);
  });
});
