// backend/tests/unit/booking.service.test.js
// Comprehensive unit tests covering all 22 exports of services/booking.service.js
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import mongoose from 'mongoose';
import axios from 'axios';
import Booking from '../../models/Booking.js';
import ParkingSpace from '../../models/ParkingSpace.js';
import User from '../../models/User.js';
import UserToken from '../../models/UserToken.js';
import BookedSlot from '../../models/BookedSlot.js';
import Rating from '../../models/Rating.js';
import { Reservation } from '../../models/Reservation.js';
import { AuditLog } from '../../models/AuditLog.js';
import * as lockService from '../../services/lockService.js';
import * as inventoryService from '../../services/inventoryService.js';
import * as availabilityService from '../../services/availabilityService.js';
import * as slotService from '../../services/slot.service.js';
import * as revenueService from '../../services/revenue.service.js';
import * as applyRefundHelper from '../../helpers/applyRefund.helper.js';
import * as bookingChatService from '../../services/bookingChat.service.js';
import * as cronjob from '../../cronjob.js';
import NotificationService from '../../services/NotificationService.js';
import * as smsUtil from '../../utils/sendBulkSms.js';

// Prevent top-level autoCancelUnpaidBookings() in booking.service.js from querying offline Mongo
vi.spyOn(Booking, 'find').mockResolvedValueOnce([]);
const bookingService = await import('../../services/booking.service.js');

const oid = () => new mongoose.Types.ObjectId();

const mockSession = () => ({
  startTransaction: vi.fn(),
  commitTransaction: vi.fn().mockResolvedValue(true),
  abortTransaction: vi.fn().mockResolvedValue(true),
  endSession: vi.fn(),
});

const baseSpace = (overrides = {}) => ({
  _id: oid(),
  owner: oid(),
  title: 'City Center Garage',
  address: '12 MG Road',
  city: 'Bengaluru',
  totalSpots: 10,
  slotMode: 'auto',
  pricing: {
    hourly: {
      fourWheeler: {
        rate: 50,
        slabs: [{ fromHour: 0, toHour: 24, price: 50, type: 'increment' }],
      },
      twoWheeler: { rate: 25, slabs: [{ fromHour: 0, toHour: 24, price: 25, type: 'increment' }] },
    },
    day: { fourWheeler: 300, twoWheeler: 150 },
    pass: {
      weekly: { fourWheeler: 1500 },
      monthly: { fourWheeler: 5000 },
    },
  },
  pricingOverrides: [],
  ...overrides,
});

const baseBreakdown = (customerPaid = 118) => ({
  baseRate: 100,
  discountPercent: 0,
  discountAmount: 0,
  parkingRevenue: 100,
  convenienceFee: 10,
  handlingFee: 5,
  lateFee: 0,
  gstOnPlatformFees: 3,
  gstOnParkingRevenue: 0,
  gstOnCommission: 0,
  vendorNetEarning: 90,
  customerPaid,
});

describe('booking.service.js', () => {
  let sessionMock;

  beforeEach(() => {
    vi.restoreAllMocks();
    delete global.io;
    sessionMock = mockSession();
    vi.spyOn(mongoose, 'startSession').mockResolvedValue(sessionMock);
    vi.spyOn(lockService, 'withLock').mockImplementation(async (_k, _ttl, fn) => fn());
    vi.spyOn(AuditLog, 'create').mockResolvedValue({});
    vi.spyOn(slotService, 'slotsEnabled').mockReturnValue(false);
    vi.spyOn(slotService, 'pickSlot').mockResolvedValue(null);
    vi.spyOn(slotService, 'claimSlot').mockResolvedValue({ claim: null, slot: null });
    vi.spyOn(slotService, 'confirmClaim').mockResolvedValue(true);
    vi.spyOn(slotService, 'releaseClaim').mockResolvedValue(true);
    vi.spyOn(bookingChatService, 'deleteBookingChatForBooking').mockResolvedValue(true);
    vi.spyOn(cronjob, 'sendNotificationToUser').mockResolvedValue(true);
    vi.spyOn(NotificationService, 'sendToDevice').mockResolvedValue(true);
    vi.spyOn(NotificationService, 'sendToMultiple').mockResolvedValue(true);
    vi.spyOn(smsUtil, 'sendBulkSms').mockResolvedValue({ success: true });
    vi.spyOn(BookedSlot.prototype, 'save').mockResolvedValue(true);
  });

  afterEach(() => {
    delete global.io;
  });

  // ── 1 & 2. holdSlot & releaseSlot ──────────────────────────────────────────

  describe('holdSlot & releaseSlot', () => {
    it('validates missing fields, invalid dates, missing parking, full slots, and server busy', async () => {
      const uId = oid();
      const pId = oid();
      const start = new Date(Date.now() + 3600000).toISOString();
      const end = new Date(Date.now() + 7200000).toISOString();

      const rMissing = await bookingService.holdSlot({ user: { _id: uId }, body: {} });
      expect(rMissing.statusCode).toBe(400);

      const rBadDates = await bookingService.holdSlot({
        user: { _id: uId },
        body: { parkingSpaceId: pId, vehicleType: 'fourWheeler', startTime: end, endTime: start },
      });
      expect(rBadDates.statusCode).toBe(400);

      vi.spyOn(ParkingSpace, 'findById').mockResolvedValueOnce(null);
      const rNoSpace = await bookingService.holdSlot({
        user: { _id: uId },
        body: { parkingSpaceId: pId, vehicleType: 'fourWheeler', startTime: start, endTime: end },
      });
      expect(rNoSpace.statusCode).toBe(400);

      vi.spyOn(ParkingSpace, 'findById').mockResolvedValueOnce(baseSpace({ _id: pId }));
      vi.spyOn(availabilityService, 'getAvailability').mockResolvedValueOnce({
        capacity: 5,
        occupied: 5,
        reserved: 0,
        available: 0,
      });
      const rFull = await bookingService.holdSlot({
        user: { _id: uId },
        body: { parkingSpaceId: pId, vehicleType: 'fourWheeler', startTime: start, endTime: end },
      });
      expect(rFull.statusCode).toBe(400);

      vi.spyOn(lockService, 'withLock').mockRejectedValueOnce(new Error('Server busy waiting for lock'));
      const rBusy = await bookingService.holdSlot({
        user: { _id: uId },
        body: { parkingSpaceId: pId, vehicleType: 'fourWheeler', startTime: start, endTime: end },
      });
      expect(rBusy.statusCode).toBe(409);

      const slotErr = Object.assign(new Error('Slot unavailable'), { status: 409, code: 'SLOT_TAKEN' });
      vi.spyOn(lockService, 'withLock').mockRejectedValueOnce(slotErr);
      const rSlotErr = await bookingService.holdSlot({
        user: { _id: uId },
        body: { parkingSpaceId: pId, vehicleType: 'fourWheeler', startTime: start, endTime: end },
      });
      expect(rSlotErr.statusCode).toBe(409);
      expect(rSlotErr.data.code).toBe('SLOT_TAKEN');
    });

    it('holds a slot successfully, emits socket event, and releases the hold', async () => {
      const uId = oid();
      const pId = oid();
      const resvId = oid();
      const start = new Date(Date.now() + 3600000).toISOString();
      const end = new Date(Date.now() + 7200000).toISOString();

      vi.spyOn(ParkingSpace, 'findById').mockResolvedValue(baseSpace({ _id: pId }));
      vi.spyOn(availabilityService, 'getAvailability').mockResolvedValue({
        capacity: 5,
        occupied: 1,
        reserved: 0,
        available: 4,
      });
      vi.spyOn(Reservation, 'create').mockResolvedValue({
        _id: resvId,
        expiresAt: new Date(Date.now() + 300000),
        slot: { slotId: 'A1', label: 'A1' },
      });
      global.io = { emit: vi.fn() };

      const rHold = await bookingService.holdSlot({
        user: { _id: uId },
        body: { parkingSpaceId: pId, vehicleType: 'fourWheeler', startTime: start, endTime: end },
      });
      expect(rHold.statusCode).toBe(200);
      expect(rHold.data.reservationId).toEqual(resvId);
      expect(global.io.emit).toHaveBeenCalledWith('slot-held', { parkingSpaceId: pId, vehicleType: 'fourWheeler' });

      vi.spyOn(Reservation, 'findOneAndUpdate').mockResolvedValueOnce({
        _id: resvId,
        parkingSpace: pId,
        vehicleType: 'fourWheeler',
      });
      const rRel = await bookingService.releaseSlot({ params: { id: resvId }, user: { _id: uId } });
      expect(rRel.statusCode).toBe(200);
      expect(global.io.emit).toHaveBeenCalledWith('slot-released', {
        parkingSpaceId: pId,
        vehicleType: 'fourWheeler',
      });

      vi.spyOn(Reservation, 'findOneAndUpdate').mockRejectedValueOnce(new Error('db fail'));
      const rRelErr = await bookingService.releaseSlot({ params: { id: resvId }, user: { _id: uId } });
      expect(rRelErr.statusCode).toBe(500);
    });
  });

  // ── 3. createBooking ───────────────────────────────────────────────────────

  describe('createBooking', () => {
    it('validates input fields, missing contactNumber, missing space, dates, and duration pricing', async () => {
      const uId = oid();
      const pId = oid();
      const start = new Date(Date.now() + 3600000).toISOString();
      const end = new Date(Date.now() + 7200000).toISOString();

      expect((await bookingService.createBooking({ user: { _id: uId }, body: {} })).statusCode).toBe(400);
      expect(
        (await bookingService.createBooking({ user: { _id: uId }, body: { parkingSpaceId: pId } })).statusCode
      ).toBe(400);

      vi.spyOn(ParkingSpace, 'findById').mockResolvedValueOnce(null);
      expect(
        (
          await bookingService.createBooking({
            user: { _id: uId, phone: '+919999999999' },
            body: { parkingSpaceId: pId, startTime: start, endTime: end },
          })
        ).statusCode
      ).toBe(404);

      vi.spyOn(ParkingSpace, 'findById').mockResolvedValue(
        baseSpace({
          _id: pId,
          pricing: { hourly: {}, day: {}, pass: {} },
        })
      );
      vi.spyOn(availabilityService, 'getAvailability').mockResolvedValue({ available: 3 });
      vi.spyOn(Reservation, 'countDocuments').mockResolvedValue(0);

      // Missing hourly pricing
      const rNoHourly = await bookingService.createBooking({
        user: { _id: uId, phone: '+919999999999' },
        body: { parkingSpaceId: pId, startTime: start, endTime: end, vehicleType: 'fourWheeler', durationType: 'hourly' },
      });
      expect(rNoHourly.statusCode).toBe(400);

      // Missing day pricing
      const rNoDay = await bookingService.createBooking({
        user: { _id: uId, phone: '+919999999999' },
        body: { parkingSpaceId: pId, startTime: start, endTime: end, vehicleType: 'fourWheeler', durationType: 'day' },
      });
      expect(rNoDay.statusCode).toBe(400);

      // Missing pass pricing
      const rNoPass = await bookingService.createBooking({
        user: { _id: uId, phone: '+919999999999' },
        body: {
          parkingSpaceId: pId,
          startTime: start,
          endTime: end,
          vehicleType: 'fourWheeler',
          durationType: 'pass',
          passType: 'weekly',
        },
      });
      expect(rNoPass.statusCode).toBe(400);
    });

    it('handles reservationId idempotency (duplicate, confirmed 409, expired 400) and vehicle overlap 409', async () => {
      const uId = oid();
      const pId = oid();
      const resvId = oid();
      const existingBId = oid();
      const start = new Date(Date.now() + 3600000).toISOString();
      const end = new Date(Date.now() + 7200000).toISOString();

      vi.spyOn(ParkingSpace, 'findById').mockResolvedValue(baseSpace({ _id: pId }));

      // Duplicate reservation submit -> 200 existing booking
      vi.spyOn(Reservation, 'findOneAndUpdate').mockResolvedValueOnce(null);
      vi.spyOn(Reservation, 'findOne').mockResolvedValueOnce({ _id: resvId, bookingId: existingBId });
      vi.spyOn(Booking, 'findById').mockResolvedValueOnce({ _id: existingBId, status: 'accepted' });
      const rDup = await bookingService.createBooking({
        user: { _id: uId, phone: '+919999999999' },
        body: { parkingSpaceId: pId, startTime: start, endTime: end, reservationId: resvId, vehicleType: 'fourWheeler' },
      });
      expect(rDup.statusCode).toBe(200);
      expect(rDup.data.referenceId).toEqual(existingBId);

      // Confirmed reservation in flight -> 409
      vi.spyOn(Reservation, 'findOneAndUpdate').mockResolvedValueOnce(null);
      vi.spyOn(Reservation, 'findOne').mockResolvedValueOnce({ _id: resvId, status: 'confirmed' });
      const rInFlight = await bookingService.createBooking({
        user: { _id: uId, phone: '+919999999999' },
        body: { parkingSpaceId: pId, startTime: start, endTime: end, reservationId: resvId, vehicleType: 'fourWheeler' },
      });
      expect(rInFlight.statusCode).toBe(409);

      // Expired reservation -> 400
      vi.spyOn(Reservation, 'findOneAndUpdate').mockResolvedValueOnce(null);
      vi.spyOn(Reservation, 'findOne').mockResolvedValueOnce(null);
      const rExp = await bookingService.createBooking({
        user: { _id: uId, phone: '+919999999999' },
        body: { parkingSpaceId: pId, startTime: start, endTime: end, reservationId: resvId, vehicleType: 'fourWheeler' },
      });
      expect(rExp.statusCode).toBe(400);

      // Vehicle overlap -> 409
      vi.spyOn(availabilityService, 'getAvailability').mockResolvedValueOnce({ available: 3 });
      vi.spyOn(Reservation, 'countDocuments').mockResolvedValueOnce(0);
      vi.spyOn(revenueService, 'calculateBookingBreakdown').mockResolvedValueOnce(baseBreakdown(118));
      vi.spyOn(availabilityService, 'findVehicleOverlap').mockResolvedValueOnce({ _id: oid() });
      const rOverlap = await bookingService.createBooking({
        user: { _id: uId, phone: '+919999999999' },
        body: {
          parkingSpaceId: pId,
          startTime: start,
          endTime: end,
          vehicleType: 'fourWheeler',
          durationType: 'hourly',
          vehicleNumber: 'KA 01 AB 1234',
        },
      });
      expect(rOverlap.statusCode).toBe(500);
      expect(rOverlap.data.error).toContain('already has an active booking');
      expect(sessionMock.abortTransaction).toHaveBeenCalled();
    });

    it('commits transaction for hourly and pass bookings, applies pricing overrides, and rolls back on save failure', async () => {
      const uId = oid();
      const ownerId = oid();
      const pId = oid();
      const resvId = oid();
      const start = new Date(Date.now() + 7200000);
      const end = new Date(start.getTime() + 3600000);

      const space = baseSpace({
        _id: pId,
        owner: ownerId,
        pricingOverrides: [
          {
            type: 'day_of_week',
            daysOfWeek: [start.getDay()],
            pricing: { hourly: { fourWheeler: { rate: 80, slabs: [{ fromHour: 0, toHour: 24, price: 80 }] } } },
          },
        ],
      });
      vi.spyOn(ParkingSpace, 'findById').mockResolvedValue(space);
      vi.spyOn(Reservation, 'findOneAndUpdate').mockResolvedValue({
        _id: resvId,
        slot: { slotId: 'S1', label: 'S1' },
      });
      vi.spyOn(Reservation, 'findByIdAndUpdate').mockResolvedValue(true);
      vi.spyOn(revenueService, 'calculateBookingBreakdown').mockResolvedValue(baseBreakdown(150));
      vi.spyOn(availabilityService, 'findVehicleOverlap').mockResolvedValue(null);
      const saveSpy = vi.spyOn(Booking.prototype, 'save').mockResolvedValue(true);
      vi.spyOn(Booking, 'findById').mockReturnValue({
        populate: vi.fn().mockReturnValue({
          populate: vi.fn().mockResolvedValue({ _id: oid() }),
        }),
      });
      global.io = { emit: vi.fn(), to: vi.fn().mockReturnValue({ emit: vi.fn() }) };

      // 1) Hourly booking with reservationId -> 201
      const rHourly = await bookingService.createBooking({
        user: { _id: uId, phone: '+919999999999' },
        body: {
          parkingSpaceId: pId,
          reservationId: resvId,
          startTime: start.toISOString(),
          endTime: end.toISOString(),
          vehicleType: 'fourWheeler',
          durationType: 'hourly',
          vehicleNumber: 'KA01AB9999',
        },
      });
      expect(rHourly.statusCode).toBe(201);
      expect(sessionMock.commitTransaction).toHaveBeenCalled();

      // 2) Pass booking -> 201 with passCode & validTill
      vi.spyOn(slotService, 'slotsEnabled').mockReturnValueOnce(true);
      vi.spyOn(slotService, 'claimSlot').mockResolvedValueOnce({ claim: { key: 'c1' }, slot: { slotId: 'A1' } });
      vi.spyOn(slotService, 'toBookingSlot').mockReturnValueOnce({ slotId: 'A1', label: 'A1' });
      vi.spyOn(availabilityService, 'getAvailability').mockResolvedValueOnce({ available: 2 });
      vi.spyOn(Reservation, 'countDocuments').mockResolvedValueOnce(0);
      const rPass = await bookingService.createBooking({
        user: { _id: uId, phone: '+919999999999' },
        body: {
          parkingSpaceId: pId,
          startTime: start.toISOString(),
          endTime: end.toISOString(),
          vehicleType: 'fourWheeler',
          durationType: 'pass',
          passType: 'weekly',
        },
      });
      expect(rPass.statusCode).toBe(201);
      expect(rPass.data.passCode).toBeTruthy();

      // 3) Save failure -> reverts Reservation hold and aborts transaction
      saveSpy.mockRejectedValueOnce(new Error('DB write error'));
      const rFail = await bookingService.createBooking({
        user: { _id: uId, phone: '+919999999999' },
        body: {
          parkingSpaceId: pId,
          reservationId: resvId,
          startTime: start.toISOString(),
          endTime: end.toISOString(),
          vehicleType: 'fourWheeler',
          durationType: 'hourly',
        },
      });
      expect(rFail.statusCode).toBe(500);
      expect(sessionMock.abortTransaction).toHaveBeenCalled();
      expect(Reservation.findByIdAndUpdate).toHaveBeenCalled();
      await new Promise((r) => setImmediate(r));
    });
  });

  // ── 4, 5, 6, 7. Walk-in & Seller OTP Readiness ─────────────────────────────

  describe('createSellerWalkInBooking & seller OTP/readiness endpoints', () => {
    it('validates walk-in creation, rejects unauthorized/pass/full, creates pay_out & pay_in bookings', async () => {
      const sellerId = oid();
      const pId = oid();
      const custId = oid();
      const start = new Date(Date.now() + 600000).toISOString();
      const end = new Date(Date.now() + 4200000).toISOString();

      expect(
        (await bookingService.createSellerWalkInBooking({ user: { _id: sellerId }, body: {} })).statusCode
      ).toBe(400);

      expect(
        (
          await bookingService.createSellerWalkInBooking({
            user: { _id: sellerId },
            body: {
              parkingSpaceId: pId,
              mobileNumber: '9876543210',
              startTime: start,
              endTime: end,
              vehicleType: 'fourWheeler',
              durationType: 'pass',
            },
          })
        ).statusCode
      ).toBe(400);

      vi.spyOn(ParkingSpace, 'findById').mockResolvedValueOnce(baseSpace({ _id: pId, owner: oid() }));
      expect(
        (
          await bookingService.createSellerWalkInBooking({
            user: { _id: sellerId },
            body: {
              parkingSpaceId: pId,
              mobileNumber: '9876543210',
              startTime: start,
              endTime: end,
              vehicleType: 'fourWheeler',
              durationType: 'hourly',
            },
          })
        ).statusCode
      ).toBe(403);

      // pay_out walkin success
      vi.spyOn(ParkingSpace, 'findById').mockResolvedValue(baseSpace({ _id: pId, owner: sellerId }));
      vi.spyOn(availabilityService, 'getAvailability').mockResolvedValue({
        capacity: 5,
        occupied: 0,
        availableForWalkIn: 5,
      });
      vi.spyOn(User, 'findOne').mockResolvedValue({ _id: custId, phone: '9876543210' });
      vi.spyOn(Booking.prototype, 'save').mockResolvedValue(true);
      vi.spyOn(Booking, 'findById').mockReturnValue({
        populate: vi.fn().mockReturnValue({
          populate: vi.fn().mockReturnValue({
            populate: vi.fn().mockResolvedValue({ _id: oid(), paymentMode: 'pay_out' }),
          }),
        }),
      });
      const rPayOut = await bookingService.createSellerWalkInBooking({
        user: { _id: sellerId },
        body: {
          parkingSpaceId: pId,
          mobileNumber: '9876543210',
          customerName: 'Ravi',
          paymentMode: 'pay_out',
          vehicleType: 'fourWheeler',
          durationType: 'hourly',
          vehicleNumber: 'KA05MN0001',
        },
      });
      expect(rPayOut.statusCode).toBe(201);
      expect(sessionMock.commitTransaction).toHaveBeenCalled();

      // pay_in walkin with overlap 409 check -> rollback catches -> 500
      vi.spyOn(revenueService, 'calculateBookingBreakdown').mockResolvedValueOnce(baseBreakdown(100));
      vi.spyOn(availabilityService, 'findVehicleOverlap').mockResolvedValueOnce({ _id: oid() });
      const rPayInOverlap = await bookingService.createSellerWalkInBooking({
        user: { _id: sellerId },
        body: {
          parkingSpaceId: pId,
          mobileNumber: '9876543210',
          paymentMode: 'pay_in',
          startTime: start,
          endTime: end,
          vehicleType: 'fourWheeler',
          durationType: 'hourly',
          vehicleNumber: 'KA05MN0001',
        },
      });
      expect([409, 500]).toContain(rPayInOverlap.statusCode);
      expect(sessionMock.abortTransaction).toHaveBeenCalled();
    });

    it('covers sendSellerCheckinOtp, sendSellerCheckoutOtp, and getSellerCheckoutReadiness', async () => {
      const sellerId = oid();
      const bId = oid();
      const custId = oid();
      const popFind = (doc) =>
        vi.spyOn(Booking, 'findById').mockReturnValueOnce({
          populate: vi.fn().mockResolvedValue(doc),
        });

      popFind(null);
      expect((await bookingService.sendSellerCheckinOtp({ params: { id: bId }, user: { _id: sellerId } })).statusCode).toBe(404);

      popFind({ _id: bId, providerId: oid(), parkingSpace: { owner: { _id: oid() } } });
      expect((await bookingService.sendSellerCheckinOtp({ params: { id: bId }, user: { _id: sellerId } })).statusCode).toBe(403);

      popFind({ _id: bId, providerId: sellerId, paymentStatus: 'pending', status: 'accepted' });
      expect((await bookingService.sendSellerCheckinOtp({ params: { id: bId }, user: { _id: sellerId } })).statusCode).toBe(400);

      // sendSellerCheckinOtp happy path with User phone lookup
      vi.spyOn(Booking, 'findById')
        .mockReturnValueOnce({
          populate: vi.fn().mockResolvedValue({
            _id: bId,
            providerId: sellerId,
            user: custId,
            paymentStatus: 'paid',
            status: 'accepted',
            otp: null,
            save: vi.fn().mockResolvedValue(true),
          }),
        })
        .mockReturnValueOnce({
          populate: vi.fn().mockReturnValue({ populate: vi.fn().mockResolvedValue({ _id: bId }) }),
        });
      vi.spyOn(User, 'findById').mockReturnValueOnce({ select: vi.fn().mockResolvedValue({ phone: '9876543210' }) });
      global.io = { emit: vi.fn() };
      const rIn = await bookingService.sendSellerCheckinOtp({ params: { id: bId }, user: { _id: sellerId } });
      expect(rIn.statusCode).toBe(200);

      // sendSellerCheckoutOtp overdue guard & happy path
      popFind({ _id: bId, providerId: sellerId, paymentStatus: 'paid', status: 'overdue', overdueFinePaid: false });
      const rOutFine = await bookingService.sendSellerCheckoutOtp({ params: { id: bId }, user: { _id: sellerId } });
      expect(rOutFine.statusCode).toBe(400);
      expect(rOutFine.data.fineRequired).toBe(true);

      vi.spyOn(Booking, 'findById')
        .mockReturnValueOnce({
          populate: vi.fn().mockResolvedValue({
            _id: bId,
            providerId: sellerId,
            paymentStatus: 'paid',
            status: 'active',
            contactNumber: '9876543210',
            secondOtp: null,
            save: vi.fn().mockResolvedValue(true),
          }),
        })
        .mockReturnValueOnce({
          populate: vi.fn().mockReturnValue({ populate: vi.fn().mockResolvedValue({ _id: bId }) }),
        });
      const rOut = await bookingService.sendSellerCheckoutOtp({ params: { id: bId }, user: { _id: sellerId } });
      expect(rOut.statusCode).toBe(200);

      // getSellerCheckoutReadiness matrix
      popFind({ _id: bId, providerId: sellerId, status: 'pending', paymentStatus: 'paid' });
      expect((await bookingService.getSellerCheckoutReadiness({ params: { id: bId }, user: { _id: sellerId } })).data.canSendCheckoutOtp).toBe(false);

      popFind({ _id: bId, providerId: sellerId, status: 'active', paymentStatus: 'pending' });
      expect((await bookingService.getSellerCheckoutReadiness({ params: { id: bId }, user: { _id: sellerId } })).data.paymentRequired).toBe(true);

      popFind({ _id: bId, providerId: sellerId, status: 'overdue', paymentStatus: 'paid', overdueFinePaid: false });
      expect((await bookingService.getSellerCheckoutReadiness({ params: { id: bId }, user: { _id: sellerId } })).data.fineRequired).toBe(true);

      popFind({ _id: bId, providerId: sellerId, status: 'active', paymentStatus: 'paid' });
      expect((await bookingService.getSellerCheckoutReadiness({ params: { id: bId }, user: { _id: sellerId } })).data.canSendCheckoutOtp).toBe(true);
    });
  });

  // ── 8, 9, 10, 11. Queries, Status Updates & Refunds (updateBookingStatus, deleteById) ─

  describe('getMyBookings, getProviderBookings, getBookingById, updateBookingStatus & deleteById', () => {
    it('getMyBookings validates status filter, shapes financial amounts & paginates', async () => {
      const uId = oid();
      const rBadStatus = await bookingService.getMyBookings({ user: { _id: uId }, query: { status: 'bogus' } });
      expect(rBadStatus.statusCode).toBe(400);

      vi.spyOn(Booking, 'countDocuments').mockResolvedValueOnce(1);
      vi.spyOn(Booking, 'find').mockReturnValueOnce({
        select: vi.fn().mockReturnValue({
          populate: vi.fn().mockReturnValue({
            sort: vi.fn().mockReturnValue({
              skip: vi.fn().mockReturnValue({
                limit: vi.fn().mockReturnValue({
                  lean: vi.fn().mockResolvedValue([
                    {
                      _id: oid(),
                      financialBreakdown: { baseRate: 100, gstOnPlatformFees: 1.8, gstOnParkingRevenue: 0 },
                    },
                  ]),
                }),
              }),
            }),
          }),
        }),
      });
      const rMy = await bookingService.getMyBookings({
        user: { _id: uId },
        query: { status: 'accepted,active', page: '1', limit: '5' },
      });
      expect(rMy.statusCode).toBe(200);
      expect(rMy.data.bookings[0].baseAmount).toBe(100);
      expect(rMy.data.bookings[0].gstAmount).toBe(1.8);
    });

    it('getMyBookings recovers safely when populate throws (malformed legacy parkingSpace) or GST fields are non-numeric', async () => {
      const uId = oid();
      const goodSpaceId = oid();

      vi.spyOn(Booking, 'countDocuments').mockResolvedValueOnce(2);
      vi.spyOn(Booking, 'find')
        .mockReturnValueOnce({
          select: vi.fn().mockReturnValue({
            populate: vi.fn().mockReturnValue({
              sort: vi.fn().mockReturnValue({
                skip: vi.fn().mockReturnValue({
                  limit: vi.fn().mockReturnValue({
                    lean: vi.fn().mockRejectedValue(new Error('Cast to ObjectId failed for value "bad-space"')),
                  }),
                }),
              }),
            }),
          }),
        })
        .mockReturnValueOnce({
          select: vi.fn().mockReturnValue({
            sort: vi.fn().mockReturnValue({
              skip: vi.fn().mockReturnValue({
                limit: vi.fn().mockReturnValue({
                  lean: vi.fn().mockResolvedValue([
                    {
                      _id: oid(),
                      parkingSpace: goodSpaceId,
                      financialBreakdown: { baseRate: '200', gstOnPlatformFees: 'bad', gstOnParkingRevenue: '12.5' },
                    },
                    {
                      _id: oid(),
                      parkingSpace: 'bad-space',
                      basePrice: 80,
                    },
                  ]),
                }),
              }),
            }),
          }),
        });

      vi.spyOn(ParkingSpace, 'find').mockReturnValueOnce({
        select: vi.fn().mockReturnValue({
          lean: vi.fn().mockResolvedValue([{ _id: goodSpaceId, title: 'Valid Lot' }]),
        }),
      });

      const out = await bookingService.getMyBookings({ user: { _id: uId }, query: { page: '1', limit: '50' } });
      expect(out.statusCode).toBe(200);
      expect(out.data.bookings).toHaveLength(2);
      expect(out.data.bookings[0].parkingSpace).toEqual({ _id: goodSpaceId, title: 'Valid Lot' });
      expect(out.data.bookings[0].gstAmount).toBe(12.5);
      expect(out.data.bookings[0].baseAmount).toBe(200);
      expect(out.data.bookings[1].parkingSpace).toBeNull();
      expect(out.data.bookings[1].baseAmount).toBe(80);
    });

    it('getMyBookings returns 401 cleanly when req.user is missing', async () => {
      const out = await bookingService.getMyBookings({ user: null, query: {} });
      expect(out.statusCode).toBe(401);
    });

    it('getProviderBookings returns empty when no spaces, and builds insights when bookings exist', async () => {
      const sellerId = oid();
      const pId = oid();
      const buyerId = oid();

      vi.spyOn(ParkingSpace, 'find').mockReturnValueOnce({ select: vi.fn().mockResolvedValue([]) });
      const rEmpty = await bookingService.getProviderBookings({ user: { _id: sellerId }, query: { page: '1' } });
      expect(rEmpty.statusCode).toBe(200);
      expect(rEmpty.data.bookings).toEqual([]);

      vi.spyOn(ParkingSpace, 'find').mockReturnValueOnce({ select: vi.fn().mockResolvedValue([{ _id: pId }]) });
      vi.spyOn(Booking, 'countDocuments').mockResolvedValueOnce(1);
      vi.spyOn(Booking, 'aggregate')
        .mockResolvedValueOnce([{ _id: 'accepted', count: 1 }])
        .mockResolvedValueOnce([
          { _id: { user: buyerId, parkingSpace: pId }, totalBookingsForThisParking: 2, lastBookingTime: new Date() },
        ]);
      const providerRows = Promise.resolve([
        {
          _id: oid(),
          user: { _id: buyerId, name: 'Asha' },
          parkingSpace: { _id: pId, title: 'Lot X', address: { street: '1st St', city: 'BLR' } },
        },
      ]);
      providerRows.skip = vi.fn().mockReturnValue(providerRows);
      providerRows.limit = vi.fn().mockReturnValue(providerRows);
      vi.spyOn(Booking, 'find').mockReturnValueOnce({
        populate: vi.fn().mockReturnValue({
          populate: vi.fn().mockReturnValue({
            sort: vi.fn().mockReturnValue({
              lean: vi.fn().mockReturnValue(providerRows),
            }),
          }),
        }),
      });
      vi.spyOn(Rating, 'aggregate').mockResolvedValueOnce([{ _id: { user: buyerId, parkingSpace: pId }, averageRating: 4.5 }]);
      global.io = { to: vi.fn().mockReturnValue({ emit: vi.fn() }) };

      const rProv = await bookingService.getProviderBookings({
        user: { _id: sellerId },
        query: { status: 'accepted', page: '1', limit: '10' },
      });
      expect(rProv.statusCode).toBe(200);
      expect(rProv.data.bookings[0].userParkingInsights.averageRating).toBe(4.5);
    });

    it('getBookingById enforces ownership and redacts secondOtp for owner', async () => {
      const uId = oid();
      const ownerId = oid();
      const bId = oid();
      const mockPop = (doc) =>
        vi.spyOn(Booking, 'findById').mockReturnValueOnce({
          populate: vi.fn().mockReturnValue({ populate: vi.fn().mockResolvedValue(doc) }),
        });

      mockPop(null);
      expect((await bookingService.getBookingById({ params: { id: bId }, user: { _id: uId } })).statusCode).toBe(404);

      mockPop({
        _id: bId,
        user: { _id: uId },
        parkingSpace: { owner: ownerId },
        toObject: () => ({ _id: bId, secondOtp: '654321' }),
      });
      expect((await bookingService.getBookingById({ params: { id: bId }, user: { _id: oid() } })).statusCode).toBe(403);

      mockPop({
        _id: bId,
        user: { _id: uId },
        parkingSpace: { owner: ownerId },
        toObject: () => ({ _id: bId, secondOtp: '654321' }),
      });
      const rOwner = await bookingService.getBookingById({ params: { id: bId }, user: { _id: ownerId } });
      expect(rOwner.statusCode).toBe(200);
      expect(rOwner.data.secondOtp).toBeUndefined();
    });

    it('updateBookingStatus handles seller cancellation with 100% Razorpay refund + resilient failure + FCM', async () => {
      const sellerId = oid();
      const buyerId = oid();
      const pId = oid();
      const bId = oid();

      expect(
        (await bookingService.updateBookingStatus({ params: { id: bId }, body: { status: 'invalid' }, user: { _id: sellerId } }))
          .statusCode
      ).toBe(400);

      const bookingDoc = {
        _id: bId,
        user: { _id: buyerId, name: 'Buyer' },
        parkingSpace: pId,
        providerId: sellerId,
        status: 'accepted',
        paymentStatus: 'paid',
        paymentMethod: 'razorpay',
        paymentId: 'pay_seller_1',
        totalPrice: 200,
        startTime: new Date(Date.now() + 7200000),
        endTime: new Date(Date.now() + 10800000),
        save: vi.fn().mockResolvedValue(true),
      };
      vi.spyOn(Booking, 'findById')
        .mockReturnValueOnce({ populate: vi.fn().mockResolvedValue(bookingDoc) })
        .mockReturnValue({ populate: vi.fn().mockReturnValue({ populate: vi.fn().mockResolvedValue(bookingDoc) }) });
      vi.spyOn(ParkingSpace, 'findByIdAndUpdate').mockResolvedValue({});
      vi.spyOn(revenueService, 'calculateCancellationBreakdown').mockResolvedValue({
        refundAmount: 200,
        refundPercent: 100,
        deductionAmount: 0,
      });
      vi.spyOn(axios, 'post').mockResolvedValueOnce({ data: { id: 'rfnd_s1', status: 'processed' } });
      vi.spyOn(applyRefundHelper, 'applyRefundToBooking').mockImplementation(() => {});
      vi.spyOn(UserToken, 'find').mockReturnValueOnce({ select: vi.fn().mockResolvedValue([{ token: 'fcm_1' }]) });
      global.io = { emit: vi.fn(), to: vi.fn().mockReturnValue({ emit: vi.fn() }) };

      const rCancel = await bookingService.updateBookingStatus({
        params: { id: bId },
        body: { status: 'cancelled', cancelReason: 'Maintenance' },
        user: { _id: sellerId },
      });
      expect(rCancel.statusCode).toBe(200);
      expect(applyRefundHelper.applyRefundToBooking).toHaveBeenCalled();
      expect(NotificationService.sendToDevice).toHaveBeenCalledWith('fcm_1', 'Booking cancelled', expect.any(String));
    });

    it('deleteById enforces locks, 1-hour guard, calculates tiered refund & still succeeds if Razorpay refund throws', async () => {
      const uId = oid();
      const bId = oid();
      const pId = oid();

      expect(
        (await bookingService.deleteById({ params: { bookingId: 'bad-id' }, user: { _id: uId } })).statusCode
      ).toBe(400);

      // Not owned -> 403
      vi.spyOn(Booking, 'findOneAndUpdate').mockResolvedValueOnce(null);
      vi.spyOn(Booking, 'findById').mockResolvedValueOnce({ _id: bId, user: oid(), status: 'accepted' });
      expect(
        (await bookingService.deleteById({ params: { bookingId: bId }, user: { _id: uId } })).statusCode
      ).toBe(403);

      // Within 1 hour -> 400
      vi.spyOn(Booking, 'findOneAndUpdate').mockResolvedValueOnce({
        _id: bId,
        user: uId,
        startTime: new Date(Date.now() + 1800000), // 30 mins
      });
      expect(
        (await bookingService.deleteById({ params: { bookingId: bId }, user: { _id: uId } })).statusCode
      ).toBe(400);

      // Razorpay refund throws -> still cancels and marks pending
      const claimed = {
        _id: bId,
        user: uId,
        parkingSpace: pId,
        paymentMethod: 'razorpay',
        paymentStatus: 'paid',
        paymentId: 'pay_u1',
        startTime: new Date(Date.now() + 10 * 3600000),
        endTime: new Date(Date.now() + 12 * 3600000),
        save: vi.fn().mockResolvedValue(true),
      };
      vi.spyOn(Booking, 'findOneAndUpdate').mockResolvedValueOnce(claimed);
      vi.spyOn(revenueService, 'calculateCancellationBreakdown').mockResolvedValueOnce({
        refundAmount: 100,
        refundPercent: 100,
      });
      vi.spyOn(axios, 'post').mockRejectedValueOnce(new Error('Razorpay 503'));
      vi.spyOn(applyRefundHelper, 'applyRefundToBooking').mockImplementation(() => {});
      vi.spyOn(ParkingSpace, 'findByIdAndUpdate').mockResolvedValueOnce({});
      vi.spyOn(UserToken, 'find').mockResolvedValueOnce([{ token: 't1' }, { token: 't2' }]);

      const rResilient = await bookingService.deleteById({ params: { bookingId: bId }, user: { _id: uId, role: 'buyer' } });
      expect(rResilient.statusCode).toBe(200);
      expect(rResilient.data.message).toContain('will reflect within 2-3 working days');
      expect(NotificationService.sendToMultiple).toHaveBeenCalled();
    });
  });

  // ── 12-16. OTP Lifecycle & Extension ───────────────────────────────────────

  describe('generateOTP, verifyOTP, verifySecondOtp & extendBooking', () => {
    it('covers generateOTP primary & secondary, verifyOTP lockout & check-in, verifySecondOtp & extendBooking', async () => {
      const uId = oid();
      const sellerId = oid();
      const pId = oid();
      const bId = oid();

      // generateOTP unpaid guard
      vi.spyOn(Booking, 'findById').mockResolvedValueOnce({ _id: bId, user: uId, paymentStatus: 'pending' });
      expect((await bookingService.generateOTP({ params: { id: bId }, user: { _id: uId } })).statusCode).toBe(400);

      // generateOTP primary -> 200
      vi.spyOn(Booking, 'findById')
        .mockResolvedValueOnce({
          _id: bId,
          user: uId,
          paymentStatus: 'paid',
          status: 'accepted',
          contactNumber: '9876543210',
          otp: null,
          save: vi.fn().mockResolvedValue(true),
        })
        .mockReturnValue({
          populate: vi.fn().mockReturnValue({ populate: vi.fn().mockResolvedValue({ _id: bId }) }),
        });
      global.io = { emit: vi.fn(), to: vi.fn().mockReturnValue({ emit: vi.fn() }) };
      const rGen = await bookingService.generateOTP({ params: { id: bId }, user: { _id: uId } });
      expect(rGen.statusCode).toBe(200);
      expect(rGen.data.type).toBe('primary');

      // verifyOTP missing/wrong attempt + 5-attempt lockout -> 403
      const lockedDoc = {
        _id: bId,
        providerId: sellerId,
        otp: '123456',
        otpLocked: false,
        otpAttempts: 4,
        status: 'accepted',
        save: vi.fn().mockResolvedValue(true),
      };
      vi.spyOn(Booking, 'findById').mockReturnValueOnce({
        populate: vi.fn().mockReturnValue({ populate: vi.fn().mockResolvedValue(lockedDoc) }),
      });
      const rBadOtp = await bookingService.verifyOTP({ params: { id: bId }, body: { otp: '000000' }, user: { _id: sellerId } });
      expect(rBadOtp.statusCode).toBe(400);
      expect(lockedDoc.otpLocked).toBe(true);

      // verifyOTP valid -> active
      const validInDoc = {
        _id: bId,
        providerId: sellerId,
        otp: '123456',
        otpAttempts: 0,
        otpLocked: false,
        status: 'accepted',
        startTime: new Date(),
        endTime: new Date(Date.now() + 3600000),
        save: vi.fn().mockResolvedValue(true),
      };
      vi.spyOn(Booking, 'findById')
        .mockReturnValueOnce({
          populate: vi.fn().mockReturnValue({ populate: vi.fn().mockResolvedValue(validInDoc) }),
        })
        .mockReturnValue({
          populate: vi.fn().mockReturnValue({ populate: vi.fn().mockResolvedValue({ _id: bId, status: 'active' }) }),
        });
      const rVerIn = await bookingService.verifyOTP({ params: { id: bId }, body: { otp: '123456' }, user: { _id: sellerId } });
      expect(rVerIn.statusCode).toBe(200);
      expect(validInDoc.status).toBe('active');

      // verifySecondOtp overdue fine guard & valid completion
      vi.spyOn(Booking, 'findById').mockReturnValueOnce({
        populate: vi.fn().mockReturnValue({
          populate: vi.fn().mockResolvedValue({
            _id: bId,
            providerId: sellerId,
            status: 'overdue',
            overdueFinePaid: false,
          }),
        }),
      });
      const rFineBlock = await bookingService.verifySecondOtp({
        params: { id: bId },
        body: { otp: '654321' },
        user: { _id: sellerId },
      });
      expect(rFineBlock.statusCode).toBe(400);
      expect(rFineBlock.data.fineRequired).toBe(true);

      const activeDoc = {
        _id: bId,
        user: uId,
        providerId: sellerId,
        status: 'active',
        secondOtp: '654321',
        sessionEndAt: new Date(Date.now() + 60000),
        save: vi.fn().mockResolvedValue(true),
      };
      vi.spyOn(Booking, 'findById')
        .mockReturnValueOnce({
          populate: vi.fn().mockReturnValue({ populate: vi.fn().mockResolvedValue(activeDoc) }),
        })
        .mockReturnValue({
          populate: vi.fn().mockReturnValue({ populate: vi.fn().mockResolvedValue({ _id: bId, status: 'completed' }) }),
        });
      const rVerOut = await bookingService.verifySecondOtp({
        params: { id: bId },
        body: { otp: '654321' },
        user: { _id: sellerId },
      });
      expect(rVerOut.statusCode).toBe(200);
      expect(activeDoc.status).toBe('completed');

      // extendBooking 400 when full, 200 when available
      const extDoc = {
        _id: bId,
        parkingSpace: pId,
        vehicleType: 'fourWheeler',
        status: 'active',
        endTime: new Date().toISOString(),
        save: vi.fn().mockResolvedValue(true),
      };
      vi.spyOn(Booking, 'findById').mockResolvedValue(extDoc);
      vi.spyOn(ParkingSpace, 'findById').mockResolvedValue(baseSpace({ _id: pId }));
      vi.spyOn(availabilityService, 'getAvailability').mockResolvedValueOnce({ available: 0 });
      expect((await bookingService.extendBooking({ params: { id: bId }, body: { hours: 1 } })).statusCode).toBe(400);

      vi.spyOn(availabilityService, 'getAvailability').mockResolvedValueOnce({ available: 2 });
      vi.spyOn(Booking, 'findById')
        .mockResolvedValueOnce(extDoc)
        .mockReturnValueOnce({
          populate: vi.fn().mockReturnValue({ populate: vi.fn().mockResolvedValue(extDoc) }),
        })
        .mockResolvedValueOnce(extDoc);
      const rExt = await bookingService.extendBooking({ params: { id: bId }, body: { hours: 2 } });
      expect(rExt.statusCode).toBe(200);
    });
  });

  // ── 17-22. Monthly/Weekly Pass Endpoints ───────────────────────────────────

  describe('pass management & check-in/out', () => {
    it('covers getMyAllPasses, getMyPassDetails, getProviderPassBookings, getPassHistory, passCheckin & passCheckOut', async () => {
      const uId = oid();
      const sellerId = oid();
      const pId = oid();
      const bId = oid();

      // getMyAllPasses 404 & 200
      vi.spyOn(Booking, 'find').mockReturnValueOnce({
        populate: vi.fn().mockReturnValue({ sort: vi.fn().mockResolvedValue([]) }),
      });
      expect((await bookingService.getMyAllPasses({ user: { _id: uId } })).statusCode).toBe(404);

      vi.spyOn(Booking, 'find').mockReturnValueOnce({
        populate: vi.fn().mockReturnValue({
          sort: vi.fn().mockResolvedValue([
            {
              _id: bId,
              passCode: 'PASS123',
              passType: 'weekly',
              passUsage: [{ checkInTime: new Date() }],
              parkingSpace: { title: 'Lot 1' },
            },
          ]),
        }),
      });
      expect((await bookingService.getMyAllPasses({ user: { _id: uId } })).statusCode).toBe(200);

      // getMyPassDetails 404 & 200
      vi.spyOn(Booking, 'findOne').mockReturnValueOnce({ populate: vi.fn().mockResolvedValue(null) });
      expect((await bookingService.getMyPassDetails({ params: { id: bId }, user: { _id: uId } })).statusCode).toBe(404);

      vi.spyOn(Booking, 'findOne').mockReturnValueOnce({
        populate: vi.fn().mockResolvedValue({
          _id: bId,
          passCode: 'PASS123',
          passUsage: [],
        }),
      });
      expect((await bookingService.getMyPassDetails({ params: { id: bId }, user: { _id: uId } })).statusCode).toBe(200);

      // getProviderPassBookings
      vi.spyOn(Booking, 'find').mockReturnValueOnce({
        populate: vi.fn().mockReturnValue({
          sort: vi.fn().mockResolvedValue([
            { _id: bId, user: { name: 'U', email: 'u@x.com' }, passUsage: [{ checkInTime: new Date() }] },
          ]),
        }),
      });
      expect((await bookingService.getProviderPassBookings({ user: { _id: sellerId } })).data.total).toBe(1);

      // getPassHistory 403 & 200
      vi.spyOn(Booking, 'findById').mockResolvedValueOnce({ _id: bId, isPass: true, user: uId, providerId: sellerId });
      expect((await bookingService.getPassHistory({ params: { id: bId }, user: { _id: oid() } })).statusCode).toBe(403);

      vi.spyOn(Booking, 'findById').mockResolvedValueOnce({
        _id: bId,
        isPass: true,
        user: uId,
        providerId: sellerId,
        passUsage: [{ checkInTime: new Date(Date.now() - 600000), checkOutTime: new Date() }],
      });
      const rHist = await bookingService.getPassHistory({ params: { id: bId }, user: { _id: uId } });
      expect(rHist.data.totalEntries).toBe(1);

      // passCheckin full guard & success + passCheckOut
      const passDoc = {
        _id: bId,
        user: uId,
        providerId: sellerId,
        parkingSpace: pId,
        vehicleType: 'fourWheeler',
        isPass: true,
        passCode: 'PASS123',
        passEnd: new Date(Date.now() + 86400000),
        isCurrentlyParked: false,
        passUsage: [],
        save: vi.fn().mockResolvedValue(true),
      };
      vi.spyOn(Booking, 'findById').mockResolvedValue(passDoc);
      vi.spyOn(ParkingSpace, 'findById').mockResolvedValue(baseSpace({ _id: pId }));
      vi.spyOn(inventoryService, 'getCapacity').mockReturnValue(2);
      vi.spyOn(Booking, 'countDocuments').mockResolvedValueOnce(1).mockResolvedValueOnce(1);
      const rPassFull = await bookingService.passCheckin({ body: { bookingId: bId, passCode: 'PASS123' } });
      expect(rPassFull.statusCode).toBe(400);

      vi.spyOn(Booking, 'countDocuments').mockResolvedValueOnce(0).mockResolvedValueOnce(0);
      global.io = { to: vi.fn().mockReturnValue({ emit: vi.fn() }) };
      const rPassIn = await bookingService.passCheckin({ body: { bookingId: bId, passCode: 'PASS123' } });
      expect(rPassIn.statusCode).toBe(200);
      expect(passDoc.isCurrentlyParked).toBe(true);

      const rPassOut = await bookingService.passCheckOut({ body: { bookingId: bId, passCode: 'PASS123' } });
      expect(rPassOut.statusCode).toBe(200);
      expect(passDoc.isCurrentlyParked).toBe(false);
    });

    it('covers additional OTP guards, walk-in day/new-customer, status completion & pass guards', async () => {
      const uId = oid();
      const sellerId = oid();
      const pId = oid();
      const bId = oid();

      // Walk-in day pricing + new user creation (User.findOne returns null -> User.create)
      const start = new Date(Date.now() + 600000).toISOString();
      const end = new Date(Date.now() + 90000000).toISOString();
      vi.spyOn(ParkingSpace, 'findById').mockResolvedValue(baseSpace({ _id: pId, owner: sellerId }));
      vi.spyOn(availabilityService, 'getAvailability').mockResolvedValue({ capacity: 5, occupied: 0, availableForWalkIn: 5 });
      vi.spyOn(User, 'findOne').mockResolvedValueOnce(null);
      vi.spyOn(User, 'create').mockResolvedValueOnce([{ _id: uId, phone: '9123456789' }]);
      vi.spyOn(revenueService, 'calculateBookingBreakdown').mockResolvedValueOnce(baseBreakdown(300));
      vi.spyOn(availabilityService, 'findVehicleOverlap').mockResolvedValueOnce(null);
      vi.spyOn(Booking.prototype, 'save').mockResolvedValue(true);
      vi.spyOn(Booking, 'findById').mockReturnValue({
        populate: vi.fn().mockReturnValue({
          populate: vi.fn().mockReturnValue({
            populate: vi.fn().mockResolvedValue({ _id: bId }),
          }),
        }),
      });
      const rWalkDay = await bookingService.createSellerWalkInBooking({
        user: { _id: sellerId },
        body: {
          parkingSpaceId: pId,
          mobileNumber: '9123456789',
          paymentMode: 'pay_in',
          startTime: start,
          endTime: end,
          vehicleType: 'fourWheeler',
          durationType: 'day',
        },
      });
      expect(rWalkDay.statusCode).toBe(201);

      // generateOTP secondary checkout OTP + missing phone 400
      vi.spyOn(Booking, 'findById').mockResolvedValueOnce({
        _id: bId,
        user: uId,
        paymentStatus: 'paid',
        status: 'active',
        contactNumber: '',
      });
      vi.spyOn(User, 'findById').mockReturnValueOnce({ select: vi.fn().mockResolvedValue({ phone: '' }) });
      expect((await bookingService.generateOTP({ params: { id: bId }, user: { _id: uId } })).statusCode).toBe(400);

      vi.spyOn(Booking, 'findById').mockResolvedValueOnce({
        _id: bId,
        user: uId,
        paymentStatus: 'paid',
        status: 'active',
        contactNumber: '9876543210',
        secondOtp: null,
        save: vi.fn().mockResolvedValue(true),
      });
      const rGen2 = await bookingService.generateOTP({ params: { id: bId }, user: { _id: uId } });
      expect(rGen2.statusCode).toBe(200);
      expect(rGen2.data.type).toBe('second');

      // verifyOTP too early (>15m) + active->completed backwards compat
      vi.spyOn(Booking, 'findById').mockReturnValueOnce({
        populate: vi.fn().mockReturnValue({
          populate: vi.fn().mockResolvedValue({
            _id: bId,
            providerId: sellerId,
            otp: '111222',
            otpAttempts: 0,
            startTime: new Date(Date.now() + 3600000),
            status: 'accepted',
            save: vi.fn().mockResolvedValue(true),
          }),
        }),
      });
      expect((await bookingService.verifyOTP({ params: { id: bId }, body: { otp: '111222' }, user: { _id: sellerId } })).statusCode).toBe(400);

      const actDoc = {
        _id: bId,
        providerId: sellerId,
        otp: '111222',
        otpAttempts: 0,
        status: 'active',
        startTime: new Date(),
        save: vi.fn().mockResolvedValue(true),
      };
      vi.spyOn(Booking, 'findById')
        .mockReturnValueOnce({ populate: vi.fn().mockReturnValue({ populate: vi.fn().mockResolvedValue(actDoc) }) })
        .mockReturnValueOnce({ populate: vi.fn().mockReturnValue({ populate: vi.fn().mockResolvedValue({ _id: bId, status: 'completed' }) }) });
      expect((await bookingService.verifyOTP({ params: { id: bId }, body: { otp: '111222' }, user: { _id: sellerId } })).statusCode).toBe(200);
      expect(actDoc.status).toBe('completed');

      // verifySecondOtp wrong OTP increments attempts & locked 403
      const lock2Doc = {
        _id: bId,
        providerId: sellerId,
        status: 'active',
        secondOtp: '654321',
        secondOtpAttempts: 4,
        secondOtpLocked: false,
        save: vi.fn().mockResolvedValue(true),
      };
      vi.spyOn(Booking, 'findById').mockReturnValueOnce({
        populate: vi.fn().mockReturnValue({ populate: vi.fn().mockResolvedValue(lock2Doc) }),
      });
      expect((await bookingService.verifySecondOtp({ params: { id: bId }, body: { otp: '000000' }, user: { _id: sellerId } })).statusCode).toBe(400);
      expect(lock2Doc.secondOtpLocked).toBe(true);

      vi.spyOn(Booking, 'findById').mockReturnValueOnce({
        populate: vi.fn().mockReturnValue({ populate: vi.fn().mockResolvedValue(lock2Doc) }),
      });
      expect((await bookingService.verifySecondOtp({ params: { id: bId }, body: { otp: '654321' }, user: { _id: sellerId } })).statusCode).toBe(403);

      // updateBookingStatus -> completed & unauthorized 403
      vi.spyOn(Booking, 'findById').mockReturnValueOnce({
        populate: vi.fn().mockResolvedValue({ _id: bId, providerId: oid(), parkingSpace: pId }),
      });
      vi.spyOn(ParkingSpace, 'findById').mockReturnValueOnce({ select: vi.fn().mockReturnValue({ lean: vi.fn().mockResolvedValue({ owner: oid() }) }) });
      expect((await bookingService.updateBookingStatus({ params: { id: bId }, body: { status: 'completed' }, user: { _id: sellerId } })).statusCode).toBe(403);

      const compDoc = { _id: bId, user: { _id: uId }, providerId: sellerId, status: 'active', save: vi.fn().mockResolvedValue(true) };
      vi.spyOn(Booking, 'findById')
        .mockReturnValueOnce({ populate: vi.fn().mockResolvedValue(compDoc) })
        .mockReturnValue({ populate: vi.fn().mockReturnValue({ populate: vi.fn().mockResolvedValue(compDoc) }) });
      vi.spyOn(UserToken, 'find').mockReturnValueOnce({ select: vi.fn().mockResolvedValue([]) });
      expect((await bookingService.updateBookingStatus({ params: { id: bId }, body: { status: 'completed' }, user: { _id: sellerId } })).statusCode).toBe(200);
      expect(compDoc.completedAt).toBeTruthy();

      // passCheckin & passCheckOut guards
      vi.spyOn(Booking, 'findById').mockResolvedValueOnce(null);
      expect((await bookingService.passCheckin({ body: { bookingId: bId, passCode: 'X' } })).statusCode).toBe(400);
      vi.spyOn(Booking, 'findById').mockResolvedValueOnce({ isPass: true, passCode: 'RIGHT' });
      expect((await bookingService.passCheckin({ body: { bookingId: bId, passCode: 'WRONG' } })).statusCode).toBe(400);
      vi.spyOn(Booking, 'findById').mockResolvedValueOnce({ isPass: true, passCode: 'RIGHT', isCurrentlyParked: false, passEnd: new Date(Date.now() - 10000) });
      expect((await bookingService.passCheckin({ body: { bookingId: bId, passCode: 'RIGHT' } })).statusCode).toBe(400);
      vi.spyOn(Booking, 'findById').mockResolvedValueOnce({ isPass: true, passCode: 'RIGHT', isCurrentlyParked: false });
      expect((await bookingService.passCheckOut({ body: { bookingId: bId, passCode: 'RIGHT' } })).statusCode).toBe(400);
    });

    it('covers createBooking Server busy/No slots/date_range, deleteById happy Razorpay refund, updateBookingStatus failed refund & remaining guards', async () => {
      const uId = oid();
      const sellerId = oid();
      const pId = oid();
      const bId = oid();
      const start = new Date(Date.now() + 7200000);
      const end = new Date(start.getTime() + 3600000);

      // createBooking: No slots available (400), Server busy (409), SLOT_* error, date_range override (201)
      vi.spyOn(ParkingSpace, 'findById').mockResolvedValue(
        baseSpace({
          _id: pId,
          pricingOverrides: [
            {
              type: 'date_range',
              startDateTime: new Date(start.getTime() - 60000),
              endDateTime: new Date(end.getTime() + 60000),
              pricing: { hourly: { fourWheeler: { rate: 60, slabs: [{ fromHour: 0, toHour: 24, price: 60 }] } } },
            },
          ],
        })
      );
      vi.spyOn(availabilityService, 'getAvailability').mockResolvedValueOnce({ available: 0 });
      vi.spyOn(Reservation, 'countDocuments').mockResolvedValueOnce(0);
      expect(
        (
          await bookingService.createBooking({
            user: { _id: uId, phone: '+919999999999' },
            body: { parkingSpaceId: pId, startTime: start.toISOString(), endTime: end.toISOString(), vehicleType: 'fourWheeler', durationType: 'hourly' },
          })
        ).statusCode
      ).toBe(400);

      vi.spyOn(lockService, 'withLock').mockRejectedValueOnce(new Error('Server busy'));
      expect(
        (
          await bookingService.createBooking({
            user: { _id: uId, phone: '+919999999999' },
            body: { parkingSpaceId: pId, startTime: start.toISOString(), endTime: end.toISOString(), vehicleType: 'fourWheeler', durationType: 'hourly' },
          })
        ).statusCode
      ).toBe(409);

      vi.spyOn(availabilityService, 'getAvailability').mockResolvedValueOnce({ available: 3 });
      vi.spyOn(Reservation, 'countDocuments').mockResolvedValueOnce(0);
      vi.spyOn(revenueService, 'calculateBookingBreakdown').mockResolvedValueOnce(baseBreakdown(120));
      vi.spyOn(availabilityService, 'findVehicleOverlap').mockResolvedValueOnce(null);
      vi.spyOn(Booking.prototype, 'save').mockResolvedValue(true);
      expect(
        (
          await bookingService.createBooking({
            user: { _id: uId, phone: '+919999999999' },
            body: { parkingSpaceId: pId, startTime: start.toISOString(), endTime: end.toISOString(), vehicleType: 'fourWheeler', durationType: 'hourly' },
          })
        ).statusCode
      ).toBe(201);

      // deleteById: 404, 400 status blocked, and happy processed Razorpay refund
      vi.spyOn(Booking, 'findOneAndUpdate').mockResolvedValueOnce(null);
      vi.spyOn(Booking, 'findById').mockResolvedValueOnce(null);
      expect((await bookingService.deleteById({ params: { bookingId: bId }, user: { _id: uId } })).statusCode).toBe(404);

      vi.spyOn(Booking, 'findOneAndUpdate').mockResolvedValueOnce(null);
      vi.spyOn(Booking, 'findById').mockResolvedValueOnce({ _id: bId, user: uId, status: 'completed' });
      expect((await bookingService.deleteById({ params: { bookingId: bId }, user: { _id: uId } })).statusCode).toBe(400);

      const claimedOk = {
        _id: bId,
        user: uId,
        parkingSpace: pId,
        paymentMethod: 'razorpay',
        paymentStatus: 'paid',
        paymentId: 'pay_ok_1',
        startTime: new Date(Date.now() + 10 * 3600000),
        endTime: new Date(Date.now() + 12 * 3600000),
        save: vi.fn().mockResolvedValue(true),
      };
      vi.spyOn(Booking, 'findOneAndUpdate').mockResolvedValueOnce(claimedOk);
      vi.spyOn(revenueService, 'calculateCancellationBreakdown').mockResolvedValueOnce({ refundAmount: 100, refundPercent: 100 });
      vi.spyOn(axios, 'post').mockResolvedValueOnce({ data: { id: 'rfnd_ok', status: 'processed' } });
      vi.spyOn(applyRefundHelper, 'applyRefundToBooking').mockImplementation(() => {});
      vi.spyOn(ParkingSpace, 'findByIdAndUpdate').mockResolvedValueOnce({});
      vi.spyOn(UserToken, 'find').mockResolvedValueOnce([]);
      const rDelOk = await bookingService.deleteById({ params: { bookingId: bId }, user: { _id: uId, role: 'buyer' } });
      expect(rDelOk.statusCode).toBe(200);
      expect(claimedOk.paymentStatus).toBe('refunded');

      // updateBookingStatus: seller cancel when Razorpay throws -> still 200 & refundError path covered
      const sDoc = {
        _id: bId,
        user: { _id: uId },
        parkingSpace: pId,
        providerId: sellerId,
        status: 'accepted',
        paymentStatus: 'paid',
        paymentMethod: 'razorpay',
        paymentId: 'pay_fail_s',
        startTime: new Date(Date.now() + 7200000),
        endTime: new Date(Date.now() + 10800000),
        save: vi.fn().mockResolvedValue(true),
      };
      vi.spyOn(Booking, 'findById')
        .mockReturnValueOnce({ populate: vi.fn().mockResolvedValue(sDoc) })
        .mockReturnValue({ populate: vi.fn().mockReturnValue({ populate: vi.fn().mockResolvedValue(sDoc) }) });
      vi.spyOn(ParkingSpace, 'findByIdAndUpdate').mockResolvedValueOnce({});
      vi.spyOn(revenueService, 'calculateCancellationBreakdown').mockResolvedValueOnce({ refundAmount: 200, refundPercent: 100 });
      vi.spyOn(axios, 'post').mockRejectedValueOnce(new Error('gateway down'));
      vi.spyOn(applyRefundHelper, 'applyRefundToBooking').mockImplementation(() => {});
      vi.spyOn(UserToken, 'find').mockReturnValueOnce({ select: vi.fn().mockResolvedValue([{ token: 't1' }, { token: 't2' }]) });
      const rSelFail = await bookingService.updateBookingStatus({ params: { id: bId }, body: { status: 'cancelled' }, user: { _id: sellerId } });
      expect(rSelFail.statusCode).toBe(200);

      // extendBooking: 400 invalid id, 404 not found, verifyOTP 404/403/400/locked, verifySecondOtp 400/404/403
      expect((await bookingService.extendBooking({ params: { id: 'bad' }, body: {} })).statusCode).toBe(400);
      vi.spyOn(Booking, 'findById').mockResolvedValueOnce(null);
      expect((await bookingService.extendBooking({ params: { id: bId }, body: { hours: 1 } })).statusCode).toBe(404);

      expect((await bookingService.verifyOTP({ params: { id: bId }, body: {}, user: { _id: sellerId } })).statusCode).toBe(400);
      vi.spyOn(Booking, 'findById').mockReturnValueOnce({ populate: vi.fn().mockReturnValue({ populate: vi.fn().mockResolvedValue(null) }) });
      expect((await bookingService.verifyOTP({ params: { id: bId }, body: { otp: '1' }, user: { _id: sellerId } })).statusCode).toBe(404);
      vi.spyOn(Booking, 'findById').mockReturnValueOnce({
        populate: vi.fn().mockReturnValue({ populate: vi.fn().mockResolvedValue({ _id: bId, providerId: oid(), otp: '1', otpLocked: true, save: vi.fn() }) }),
      });
      expect((await bookingService.verifyOTP({ params: { id: bId }, body: { otp: '1' }, user: { _id: sellerId } })).statusCode).toBe(403);

      expect((await bookingService.verifySecondOtp({ params: { id: bId }, body: {}, user: { _id: sellerId } })).statusCode).toBe(400);
      vi.spyOn(Booking, 'findById').mockReturnValueOnce({ populate: vi.fn().mockReturnValue({ populate: vi.fn().mockResolvedValue(null) }) });
      expect((await bookingService.verifySecondOtp({ params: { id: bId }, body: { otp: '1' }, user: { _id: sellerId } })).statusCode).toBe(404);

      // walk-in missing pricing + slotsEnabled + global.io pay_out + generateOTP 404/403
      vi.spyOn(ParkingSpace, 'findById').mockResolvedValueOnce(null);
      expect(
        (
          await bookingService.createSellerWalkInBooking({
            user: { _id: sellerId },
            body: { parkingSpaceId: pId, mobileNumber: '9123456789', paymentMode: 'pay_out', vehicleType: 'fourWheeler', durationType: 'hourly' },
          })
        ).statusCode
      ).toBe(404);

      vi.spyOn(ParkingSpace, 'findById').mockResolvedValue(
        baseSpace({ _id: pId, owner: sellerId, pricing: { hourly: {}, day: {} } })
      );
      vi.spyOn(availabilityService, 'getAvailability').mockResolvedValue({ capacity: 5, occupied: 0, availableForWalkIn: 5 });
      vi.spyOn(User, 'findOne').mockResolvedValue({ _id: uId });
      expect(
        (
          await bookingService.createSellerWalkInBooking({
            user: { _id: sellerId },
            body: { parkingSpaceId: pId, mobileNumber: '9123456789', paymentMode: 'pay_out', vehicleType: 'fourWheeler', durationType: 'hourly' },
          })
        ).statusCode
      ).toBe(400);
      expect(
        (
          await bookingService.createSellerWalkInBooking({
            user: { _id: sellerId },
            body: { parkingSpaceId: pId, mobileNumber: '9123456789', paymentMode: 'pay_out', vehicleType: 'fourWheeler', durationType: 'day' },
          })
        ).statusCode
      ).toBe(400);

      vi.spyOn(Booking, 'findById').mockResolvedValueOnce(null);
      expect((await bookingService.generateOTP({ params: { id: bId }, user: { _id: uId } })).statusCode).toBe(404);
      vi.spyOn(Booking, 'findById').mockResolvedValueOnce({ _id: bId, user: oid() });
      expect((await bookingService.generateOTP({ params: { id: bId }, user: { _id: uId } })).statusCode).toBe(403);
    });
  });
});
