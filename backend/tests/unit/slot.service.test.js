// backend/tests/unit/slot.service.test.js
// Unit tests for physical slot assignment, availability maps, blocking, and moving in services/slot.service.js
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import mongoose from 'mongoose';
import Booking from '../../models/Booking.js';
import ParkingSpace from '../../models/ParkingSpace.js';
import { Reservation } from '../../models/Reservation.js';
import { ParkingSlot } from '../../models/ParkingSlot.js';
import { SlotBlock } from '../../models/SlotBlock.js';
import { AuditLog } from '../../models/AuditLog.js';
import * as lockService from '../../services/lockService.js';
import {
  lockKeyFor,
  slotsEnabled,
  toBookingSlot,
  busySlots,
  pickSlot,
  claimSlot,
  confirmClaim,
  releaseClaim,
  getAvailabilityMap,
  getLiveStatus,
  getTimeline,
  createBlock,
  deleteBlock,
  moveBookingSlot,
} from '../../services/slot.service.js';

const oid = () => new mongoose.Types.ObjectId();

const chainLean = (value) => ({
  select: vi.fn().mockReturnValue({ lean: vi.fn().mockResolvedValue(value) }),
  sort: vi.fn().mockReturnValue({ lean: vi.fn().mockResolvedValue(value) }),
  populate: vi.fn().mockReturnValue({ lean: vi.fn().mockResolvedValue(value) }),
  lean: vi.fn().mockResolvedValue(value),
});

describe('slot.service.js', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    delete global.io;
    vi.spyOn(lockService, 'withLock').mockImplementation(async (_k, _ttl, fn) => fn());
  });

  afterEach(() => {
    delete global.io;
  });

  it('helpers lockKeyFor, slotsEnabled, and toBookingSlot work as expected', () => {
    expect(lockKeyFor('s1', 'fourWheeler')).toBe('lock:parking:s1:fourWheeler');
    expect(slotsEnabled(null)).toBe(false);
    expect(slotsEnabled({ slotMode: 'none' })).toBe(false);
    expect(slotsEnabled({ slotMode: 'auto' })).toBe(true);
    expect(toBookingSlot(null)).toBeUndefined();
    expect(toBookingSlot({ _id: 'sl1', code: 'L1-A1', label: 'A1', levelName: 'L1' })).toEqual({
      slotId: 'sl1',
      code: 'L1-A1',
      label: 'A1',
      levelName: 'L1',
    });
  });

  it('busySlots merges blocked, held, and booked slots with booked taking precedence', async () => {
    const sBooked = oid();
    const sHeld = oid();
    const sBlocked = oid();

    vi.spyOn(Booking, 'find').mockReturnValue(
      chainLean([{ slot: { slotId: sBooked }, status: 'active' }])
    );
    vi.spyOn(Reservation, 'find').mockReturnValue(
      chainLean([
        { slot: { slotId: sHeld } },
        { slot: { slotId: sBooked } }, // duplicate should be overridden by booking
      ])
    );
    vi.spyOn(SlotBlock, 'find').mockReturnValue(chainLean([{ slot: sBlocked }]));

    const map = await busySlots(oid(), new Date(), new Date(Date.now() + 3600000));
    expect(map.get(String(sBlocked))).toEqual({ type: 'blocked' });
    expect(map.get(String(sHeld))).toEqual({ type: 'held' });
    expect(map.get(String(sBooked))).toEqual({ type: 'booked', status: 'active' });
  });

  describe('pickSlot', () => {
    const space = { _id: oid(), slotMode: 'manual' };
    const start = new Date();
    const end = new Date(Date.now() + 3600000);

    it('returns null when slots are disabled', async () => {
      const res = await pickSlot({ space: { slotMode: 'none' }, vehicleType: 'fourWheeler', start, end });
      expect(res).toBeNull();
    });

    it('validates requestedSlotId: invalid id, missing slot, wrong vehicleType, and already taken', async () => {
      vi.spyOn(Booking, 'find').mockReturnValue(chainLean([]));
      vi.spyOn(Reservation, 'find').mockReturnValue(chainLean([]));
      vi.spyOn(SlotBlock, 'find').mockReturnValue(chainLean([]));

      await expect(
        pickSlot({ space, vehicleType: 'fourWheeler', start, end, requestedSlotId: 'bad-id' })
      ).rejects.toMatchObject({ status: 400, code: 'SLOT_INVALID' });

      const slotId = oid();
      vi.spyOn(ParkingSlot, 'findOne').mockReturnValue({ lean: vi.fn().mockResolvedValue(null) });
      await expect(
        pickSlot({ space, vehicleType: 'fourWheeler', start, end, requestedSlotId: slotId })
      ).rejects.toMatchObject({ status: 400, code: 'SLOT_INVALID' });

      vi.spyOn(ParkingSlot, 'findOne').mockReturnValue({
        lean: vi.fn().mockResolvedValue({ _id: slotId, label: 'A1', vehicleType: 'twoWheeler' }),
      });
      await expect(
        pickSlot({ space, vehicleType: 'fourWheeler', start, end, requestedSlotId: slotId })
      ).rejects.toMatchObject({ status: 400, code: 'SLOT_WRONG_TYPE' });

      vi.spyOn(Booking, 'find').mockReturnValue(
        chainLean([{ slot: { slotId }, status: 'confirmed' }])
      );
      vi.spyOn(ParkingSlot, 'findOne').mockReturnValue({
        lean: vi.fn().mockResolvedValue({ _id: slotId, label: 'A1', vehicleType: 'fourWheeler' }),
      });
      await expect(
        pickSlot({ space, vehicleType: 'fourWheeler', start, end, requestedSlotId: slotId })
      ).rejects.toMatchObject({ status: 409, code: 'SLOT_TAKEN' });
    });

    it('returns requested slot when valid and free, or auto-picks lowest free slot', async () => {
      const s1 = oid();
      const s2 = oid();

      vi.spyOn(Booking, 'find').mockReturnValue(chainLean([{ slot: { slotId: s1 }, status: 'active' }]));
      vi.spyOn(Reservation, 'find').mockReturnValue(chainLean([]));
      vi.spyOn(SlotBlock, 'find').mockReturnValue(chainLean([]));

      vi.spyOn(ParkingSlot, 'findOne').mockReturnValue({
        lean: vi.fn().mockResolvedValue({ _id: s2, label: 'A2', vehicleType: 'fourWheeler' }),
      });
      const picked = await pickSlot({
        space,
        vehicleType: 'fourWheeler',
        start,
        end,
        requestedSlotId: s2,
      });
      expect(picked._id).toBe(s2);

      // Auto-pick mode
      vi.spyOn(ParkingSlot, 'find').mockReturnValue(
        chainLean([
          { _id: s1, code: 'A1', vehicleType: 'fourWheeler' },
          { _id: s2, code: 'A2', vehicleType: 'fourWheeler' },
        ])
      );
      const autoPicked = await pickSlot({ space, vehicleType: 'fourWheeler', start, end });
      expect(autoPicked._id).toBe(s2);

      // No slots at all -> null fallback
      vi.spyOn(ParkingSlot, 'find').mockReturnValue(chainLean([]));
      expect(await pickSlot({ space, vehicleType: 'fourWheeler', start, end })).toBeNull();

      // All busy -> 409 SLOT_NONE_FREE
      vi.spyOn(ParkingSlot, 'find').mockReturnValue(
        chainLean([{ _id: s1, code: 'A1', vehicleType: 'fourWheeler' }])
      );
      await expect(
        pickSlot({ space, vehicleType: 'fourWheeler', start, end })
      ).rejects.toMatchObject({ status: 409, code: 'SLOT_NONE_FREE' });
    });
  });

  describe('claimSlot, confirmClaim & releaseClaim', () => {
    it('creates, confirms, and releases slot claims safely', async () => {
      const space = { _id: oid(), slotMode: 'auto' };
      const slotId = oid();
      const start = new Date();
      const end = new Date(Date.now() + 3600000);

      expect(
        await claimSlot({ space: { slotMode: 'none' }, vehicleType: 'fourWheeler', start, end })
      ).toEqual({ slot: null, claim: null });

      vi.spyOn(Booking, 'find').mockReturnValue(chainLean([]));
      vi.spyOn(Reservation, 'find').mockReturnValue(chainLean([]));
      vi.spyOn(SlotBlock, 'find').mockReturnValue(chainLean([]));
      vi.spyOn(ParkingSlot, 'find').mockReturnValue(
        chainLean([{ _id: slotId, code: 'A1', label: 'A1', levelName: 'L1', vehicleType: 'fourWheeler' }])
      );
      const mockClaim = { _id: oid() };
      vi.spyOn(Reservation, 'create').mockResolvedValue(mockClaim);

      const { slot, claim } = await claimSlot({
        space,
        vehicleType: 'fourWheeler',
        start,
        end,
        userId: oid(),
      });
      expect(slot._id).toBe(slotId);
      expect(claim).toBe(mockClaim);

      const updateSpy = vi.spyOn(Reservation, 'updateOne').mockResolvedValue({ modifiedCount: 1 });
      await confirmClaim(claim, 'booking_1');
      expect(updateSpy).toHaveBeenCalledWith(
        { _id: claim._id },
        { $set: { status: 'confirmed', bookingId: 'booking_1' } }
      );

      await releaseClaim(claim);
      expect(updateSpy).toHaveBeenCalledWith(
        { _id: claim._id, status: 'slot_claim' },
        { $set: { status: 'released' } }
      );

      await confirmClaim(null, 'b');
      await releaseClaim(null);
    });
  });

  describe('Read models: getAvailabilityMap, getLiveStatus & getTimeline', () => {
    it('getAvailabilityMap handles missing space, disabled slots, invalid range, and maps statuses', async () => {
      const spaceId = oid();
      vi.spyOn(ParkingSpace, 'findById').mockReturnValue({
        select: vi.fn().mockReturnValue({ lean: vi.fn().mockResolvedValue(null) }),
      });
      await expect(getAvailabilityMap({ spaceId, start: new Date(1), end: new Date(2) })).rejects.toMatchObject({
        status: 404,
      });

      vi.spyOn(ParkingSpace, 'findById').mockReturnValue({
        select: vi.fn().mockReturnValue({
          lean: vi.fn().mockResolvedValue({ _id: spaceId, slotMode: 'none' }),
        }),
      });
      expect(await getAvailabilityMap({ spaceId, start: new Date(1), end: new Date(2) })).toEqual({
        slotMode: 'none',
        slots: [],
      });

      vi.spyOn(ParkingSpace, 'findById').mockReturnValue({
        select: vi.fn().mockReturnValue({
          lean: vi.fn().mockResolvedValue({ _id: spaceId, slotMode: 'manual' }),
        }),
      });
      await expect(
        getAvailabilityMap({ spaceId, start: new Date(200), end: new Date(100) })
      ).rejects.toMatchObject({ status: 400 });

      const sFree = oid();
      const sTaken = oid();
      const sOther = oid();
      vi.spyOn(ParkingSlot, 'find').mockReturnValue({
        select: vi.fn().mockReturnValue({
          sort: vi.fn().mockReturnValue({
            lean: vi.fn().mockResolvedValue([
              { _id: sFree, key: 'k1', code: 'A1', label: 'A1', vehicleType: 'fourWheeler' },
              { _id: sTaken, key: 'k2', code: 'A2', label: 'A2', vehicleType: 'fourWheeler' },
              { _id: sOther, key: 'k3', code: 'B1', label: 'B1', vehicleType: 'twoWheeler' },
            ]),
          }),
        }),
      });
      vi.spyOn(Booking, 'find').mockReturnValue(chainLean([{ slot: { slotId: sTaken }, status: 'active' }]));
      vi.spyOn(Reservation, 'find').mockReturnValue(chainLean([]));
      vi.spyOn(SlotBlock, 'find').mockReturnValue(chainLean([]));

      const map = await getAvailabilityMap({
        spaceId,
        start: new Date(Date.now()),
        end: new Date(Date.now() + 3600000),
        vehicleType: 'fourWheeler',
      });
      expect(map.slots.map((s) => s.status)).toEqual(['free', 'taken', 'other']);
    });

    it('getLiveStatus and getTimeline aggregate bookings and blocks accurately', async () => {
      const space = { _id: oid(), slotMode: 'auto' };
      const s1 = oid();
      const s2 = oid();
      const s3 = oid();
      const s4 = oid();

      vi.spyOn(ParkingSlot, 'find').mockReturnValue({
        select: vi.fn().mockReturnValue({
          sort: vi.fn().mockReturnValue({
            lean: vi.fn().mockResolvedValue([
              { _id: s1, code: 'A1', label: 'A1', vehicleType: 'fourWheeler' },
              { _id: s2, code: 'A2', label: 'A2', vehicleType: 'fourWheeler' },
              { _id: s3, code: 'A3', label: 'A3', vehicleType: 'fourWheeler' },
              { _id: s4, code: 'A4', label: 'A4', vehicleType: 'fourWheeler' },
            ]),
          }),
        }),
      });

      vi.spyOn(Booking, 'find')
        .mockReturnValueOnce(
          chainLean([
            { _id: oid(), slot: { slotId: s1 }, status: 'active', user: { name: 'Alice' } },
            { _id: oid(), slot: { slotId: s2 }, status: 'overdue', user: { name: 'Bob' } },
          ])
        )
        .mockReturnValueOnce(
          chainLean([{ _id: oid(), slot: { slotId: s4 }, status: 'accepted', customerName: 'Eve' }])
        );
      vi.spyOn(SlotBlock, 'find').mockReturnValue(
        chainLean([{ _id: oid(), slot: s3, start: new Date(), end: new Date(), reason: 'Maintenance' }])
      );
      vi.spyOn(Booking, 'countDocuments').mockResolvedValue(2);

      const live = await getLiveStatus({ space, at: new Date() });
      expect(live.summary).toEqual({
        total: 4,
        free: 1,
        occupied: 1,
        overdue: 1,
        blocked: 1,
        arriving: 1,
      });
      expect(live.unassignedBookings).toBe(2);

      // Timeline
      vi.spyOn(Booking, 'find').mockReturnValue(
        chainLean([{ _id: oid(), slot: { slotId: s1 }, status: 'active', startTime: new Date(), endTime: new Date() }])
      );
      vi.spyOn(SlotBlock, 'find').mockReturnValue(
        chainLean([{ _id: oid(), slot: s3, start: new Date(), end: new Date(), reason: 'Paint' }])
      );
      const timeline = await getTimeline({ space, date: new Date() });
      expect(timeline.slots).toHaveLength(4);
      expect(timeline.slots[0].bookings).toHaveLength(1);
      expect(timeline.slots[2].blocks).toHaveLength(1);
    });
  });

  describe('Control actions: createBlock, deleteBlock & moveBookingSlot', () => {
    it('createBlock validates range, handles slot conflicts, and creates block + audit log', async () => {
      const space = { _id: oid(), slotMode: 'auto' };
      const slotId = oid();

      await expect(
        createBlock({ space, slotId, start: '2026-01-02', end: '2026-01-01' })
      ).rejects.toMatchObject({ status: 400 });

      await expect(
        createBlock({ space, slotId, start: '2026-01-01', end: '2027-06-01' })
      ).rejects.toMatchObject({ status: 400 });

      vi.spyOn(ParkingSlot, 'findOne').mockReturnValue({
        lean: vi.fn().mockResolvedValue({ _id: slotId, code: 'A1', label: 'A1', vehicleType: 'fourWheeler' }),
      });

      // Conflict with active booking
      vi.spyOn(Booking, 'find').mockReturnValue(chainLean([{ slot: { slotId }, status: 'active' }]));
      vi.spyOn(Reservation, 'find').mockReturnValue(chainLean([]));
      vi.spyOn(SlotBlock, 'find').mockReturnValue(chainLean([]));

      await expect(
        createBlock({
          space,
          slotId,
          start: new Date(),
          end: new Date(Date.now() + 3600000),
        })
      ).rejects.toMatchObject({ status: 409, code: 'SLOT_TAKEN' });

      // Free -> creates block
      vi.spyOn(Booking, 'find').mockReturnValue(chainLean([]));
      vi.spyOn(SlotBlock, 'create').mockResolvedValue({ _id: oid(), reason: 'VIP' });
      vi.spyOn(AuditLog, 'create').mockResolvedValue({});

      const created = await createBlock({
        space,
        slotId,
        start: new Date(),
        end: new Date(Date.now() + 3600000),
        reason: 'VIP',
        user: { _id: oid() },
      });
      expect(created.slotId).toBe(slotId);
      expect(created.reason).toBe('VIP');
    });

    it('deleteBlock validates id, handles missing block, and deletes block', async () => {
      const space = { _id: oid() };
      await expect(deleteBlock({ space, blockId: 'bad' })).rejects.toMatchObject({ status: 400 });

      vi.spyOn(SlotBlock, 'findOneAndDelete').mockResolvedValue(null);
      await expect(deleteBlock({ space, blockId: oid() })).rejects.toMatchObject({ status: 404 });

      vi.spyOn(SlotBlock, 'findOneAndDelete').mockResolvedValue({ _id: oid(), slot: oid() });
      vi.spyOn(AuditLog, 'create').mockResolvedValue({});
      const res = await deleteBlock({ space, blockId: oid(), user: { _id: oid() } });
      expect(res.message).toBe('Slot unblocked');
    });

    it('moveBookingSlot validates ownership/state and moves booking to new slot', async () => {
      const bookingId = oid();
      const spaceId = oid();
      const ownerId = oid();
      const newSlotId = oid();

      await expect(moveBookingSlot({ bookingId: 'bad', slotId: oid(), user: {} })).rejects.toMatchObject({
        status: 400,
      });

      vi.spyOn(Booking, 'findById').mockResolvedValue(null);
      await expect(moveBookingSlot({ bookingId, slotId: newSlotId, user: {} })).rejects.toMatchObject({
        status: 404,
      });

      const booking = {
        _id: bookingId,
        parkingSpace: spaceId,
        vehicleType: 'fourWheeler',
        status: 'confirmed',
        startTime: new Date(),
        endTime: new Date(Date.now() + 3600000),
        slot: { code: 'A1' },
        save: vi.fn().mockResolvedValue(true),
      };
      vi.spyOn(Booking, 'findById').mockResolvedValue(booking);
      vi.spyOn(ParkingSpace, 'findById').mockResolvedValue({
        _id: spaceId,
        owner: ownerId,
        slotMode: 'manual',
      });

      // Unauthorized user
      await expect(
        moveBookingSlot({ bookingId, slotId: newSlotId, user: { _id: oid() } })
      ).rejects.toMatchObject({ status: 403 });

      // Authorized owner moves slot
      vi.spyOn(Booking, 'find').mockReturnValue(chainLean([]));
      vi.spyOn(Reservation, 'find').mockReturnValue(chainLean([]));
      vi.spyOn(SlotBlock, 'find').mockReturnValue(chainLean([]));
      vi.spyOn(ParkingSlot, 'findOne').mockReturnValue({
        lean: vi.fn().mockResolvedValue({
          _id: newSlotId,
          code: 'L1-A2',
          label: 'A2',
          levelName: 'L1',
          vehicleType: 'fourWheeler',
        }),
      });
      vi.spyOn(AuditLog, 'create').mockResolvedValue({});
      const emitSpy = vi.fn();
      global.io = { to: vi.fn().mockReturnValue({ emit: emitSpy }) };

      const moved = await moveBookingSlot({ bookingId, slotId: newSlotId, user: { _id: ownerId } });
      expect(moved.slot.code).toBe('L1-A2');
      expect(booking.save).toHaveBeenCalledTimes(1);
      expect(emitSpy).toHaveBeenCalledWith('slot-updated', { parkingSpaceId: spaceId });
    });
  });
});

