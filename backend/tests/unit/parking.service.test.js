// backend/tests/unit/parking.service.test.js
// Comprehensive unit tests for services/parking.service.js
import { describe, it, expect, vi, beforeEach } from 'vitest';
import mongoose from 'mongoose';
import ParkingSpace from '../../models/ParkingSpace.js';
import BookedSlot from '../../models/BookedSlot.js';
import * as SystemConfigModule from '../../models/SystemConfig.js';
import * as availabilityService from '../../services/availabilityService.js';
import * as parkingMediaService from '../../services/parkingMedia.service.js';
import * as parkingCacheService from '../../services/parkingCache.service.js';
import {
  getApplicableSpots,
  getApplicablePricing,
  normalizeOverridePricing,
  getParkingSpaceAvailability,
  setOnlineStatus,
  updateParkingSlots,
  registerParkingSpace,
  updateParkingSpace,
  updateReservePercent,
  deleteParkingSpace,
  getParkingSpaceById,
  getMyParkingSpaces,
} from '../../services/parking.service.js';

const oid = () => new mongoose.Types.ObjectId();

describe('parking.service.js', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(parkingMediaService, 'normalizePhotoUrls').mockImplementation((p) => p || []);
  });

  // ─── Pure helpers ──────────────────────────────────────────────────────────

  describe('getApplicableSpots, getApplicablePricing & normalizeOverridePricing', () => {
    it('prioritizes date_range over day_of_week over default totalSpots and pricing', () => {
      const target = new Date('2026-10-25T12:00:00.000Z'); // Sunday = 0
      const space = {
        totalSpots: 10,
        pricing: { hourly: { fourWheeler: { rate: 50 } } },
        slotOverrides: [
          { type: 'day_of_week', daysOfWeek: [0], totalSpots: 15 },
          {
            type: 'date_range',
            startDateTime: '2026-10-25T00:00:00.000Z',
            endDateTime: '2026-10-25T23:59:59.999Z',
            totalSpots: 20,
          },
        ],
        pricingOverrides: [
          { type: 'day_of_week', daysOfWeek: [0], pricing: { hourly: { fourWheeler: { rate: 75 } } } },
          {
            type: 'date_range',
            startDateTime: '2026-10-25T00:00:00.000Z',
            endDateTime: '2026-10-25T23:59:59.999Z',
            pricing: { hourly: { fourWheeler: { rate: 100 } } },
          },
        ],
      };

      expect(getApplicableSpots(space, target)).toBe(20);
      expect(getApplicablePricing(space, target).hourly.fourWheeler.rate).toBe(100);

      // Day of week only
      space.slotOverrides.pop();
      space.pricingOverrides.pop();
      expect(getApplicableSpots(space, target)).toBe(15);
      expect(getApplicablePricing(space, target).hourly.fourWheeler.rate).toBe(75);

      // Fallback default
      space.slotOverrides = [];
      space.pricingOverrides = [];
      expect(getApplicableSpots(space, target)).toBe(10);
      expect(getApplicablePricing(space, target).hourly.fourWheeler.rate).toBe(50);
      expect(getApplicablePricing(null, target)).toBeNull();
    });

    it('normalizes hourly slabs and flat day rates across vehicle types', () => {
      expect(normalizeOverridePricing(null)).toBeNull();
      const normalized = normalizeOverridePricing({
        hourly: {
          twoWheeler: { rate: 30 },
          fourWheeler: { slabs: [{ fromHour: 0, toHour: 24, price: 60, type: 'fixed' }] },
        },
        day: { rate: 250, twoWheeler: 100 },
      });

      expect(normalized.hourly.twoWheeler.slabs).toEqual([
        { fromHour: 0, toHour: 24, price: 30, type: 'increment' },
      ]);
      expect(normalized.hourly.fourWheeler.rate).toBe(60);
      expect(normalized.day).toEqual({ rate: 250, twoWheeler: 100, fourWheeler: 250, heavyWheeler: 250 });
    });
  });

  // ─── Availability, Online Status & Slot Inventory ──────────────────────────

  describe('getParkingSpaceAvailability, setOnlineStatus & updateParkingSlots', () => {
    it('getParkingSpaceAvailability returns formatted slots or throws 404 when missing/deleted', async () => {
      vi.spyOn(ParkingSpace, 'findById').mockResolvedValue(null);
      await expect(getParkingSpaceAvailability(oid())).rejects.toMatchObject({ status: 404 });

      const d1 = new Date('2026-01-01T10:00:00Z');
      const d2 = new Date('2026-01-01T12:00:00Z');
      vi.spyOn(ParkingSpace, 'findById').mockResolvedValue({
        availability: [{ slots: [{ startTime: d1, endTime: d2, isBooked: true }] }],
      });
      const res = await getParkingSpaceAvailability(oid());
      expect(res.availability).toEqual([
        { startTime: d1.toISOString(), endTime: d2.toISOString(), isBooked: true },
      ]);
    });

    it('setOnlineStatus validates id, ownership, and updates isOnline', async () => {
      const ownerId = oid();
      await expect(setOnlineStatus({ id: 'bad', user: { _id: ownerId }, isOnline: false })).rejects.toMatchObject({
        status: 400,
      });

      vi.spyOn(ParkingSpace, 'findById').mockResolvedValue(null);
      await expect(setOnlineStatus({ id: oid(), user: { _id: ownerId }, isOnline: false })).rejects.toMatchObject({
        status: 404,
      });

      vi.spyOn(ParkingSpace, 'findById').mockResolvedValue({ owner: oid() });
      await expect(setOnlineStatus({ id: oid(), user: { _id: ownerId }, isOnline: false })).rejects.toMatchObject({
        status: 403,
      });

      const doc = {
        owner: ownerId,
        isOnline: true,
        save: vi.fn().mockResolvedValue(true),
        toObject: () => ({ _id: 'p1', isOnline: false, photos: ['/p.jpg'] }),
      };
      vi.spyOn(ParkingSpace, 'findById').mockResolvedValue(doc);

      const updated = await setOnlineStatus({ id: oid(), user: { _id: ownerId }, isOnline: false });
      expect(doc.isOnline).toBe(false);
      expect(updated.message).toBe('Status updated');
    });

    it('updateParkingSlots blocks layout-managed spaces, prevents reducing below future bookings, and saves valid count', async () => {
      const ownerId = oid();
      await expect(updateParkingSlots({ id: 'bad', user: { _id: ownerId }, totalSpots: 5 })).rejects.toMatchObject({
        status: 400,
      });

      vi.spyOn(ParkingSpace, 'findById').mockResolvedValue({
        owner: ownerId,
        slotMode: 'manual',
      });
      await expect(updateParkingSlots({ id: oid(), user: { _id: ownerId }, totalSpots: 5 })).rejects.toMatchObject({
        status: 409,
      });

      vi.spyOn(ParkingSpace, 'findById').mockResolvedValue({ owner: ownerId, slotMode: 'none' });
      vi.spyOn(BookedSlot, 'countDocuments').mockResolvedValue(8);
      await expect(updateParkingSlots({ id: oid(), user: { _id: ownerId }, totalSpots: 5 })).rejects.toMatchObject({
        status: 400,
      });

      const doc = {
        owner: ownerId,
        slotMode: 'none',
        totalSpots: 10,
        save: vi.fn().mockResolvedValue(true),
        toObject: () => ({ _id: 'p1', totalSpots: 12, photos: [] }),
      };
      vi.spyOn(ParkingSpace, 'findById').mockResolvedValue(doc);
      const res = await updateParkingSlots({ id: oid(), user: { _id: ownerId }, totalSpots: 12 });
      expect(doc.totalSpots).toBe(12);
      expect(res.parkingSpace.totalSpots).toBe(12);
    });
  });

  // ─── Register, Update, Reserve Percent, Delete ─────────────────────────────

  describe('registerParkingSpace, updateParkingSpace, updateReservePercent & deleteParkingSpace', () => {
    it('registerParkingSpace validates JSON/slabs/coords/duration and saves parking space', async () => {
      const userId = oid();

      await expect(
        registerParkingSpace({ userId, body: { title: 'Bad', vehicleSpots: '{bad' } })
      ).rejects.toMatchObject({ status: 400 });

      await expect(
        registerParkingSpace({
          userId,
          body: {
            title: 'Bad Slab',
            pricing: { hourly: { twoWheeler: { slabs: [{ fromHour: 1, type: 'increment', price: 20 }] } } },
          },
        })
      ).rejects.toMatchObject({ status: 400 });

      await expect(
        registerParkingSpace({
          userId,
          body: { title: 'Bad Coords', location: { lng: 200, lat: 100 } },
        })
      ).rejects.toMatchObject({ status: 400 });

      await expect(
        registerParkingSpace({
          userId,
          body: {
            title: 'Bad Duration',
            location: [77.5, 12.9],
            registrationType: 'duration',
            startDateTime: '2026-10-10T10:00:00Z',
            endDateTime: '2026-10-09T10:00:00Z',
          },
        })
      ).rejects.toMatchObject({ status: 400 });

      const saveSpy = vi.spyOn(ParkingSpace.prototype, 'save').mockResolvedValue(true);
      const res = await registerParkingSpace({
        userId,
        body: {
          title: 'City Center Lot',
          description: 'Covered',
          location: JSON.stringify({ lat: 12.97, lng: 77.59 }),
          address: JSON.stringify({ city: 'Bengaluru', state: 'KA' }),
          totalSpots: 15,
          amenities: 'CCTV, Security',
          discount: 120,
          pricing: JSON.stringify({
            hourly: { fourWheeler: { slabs: [{ fromHour: 0, toHour: 2, type: 'fixed', price: 50 }] } },
          }),
          pricingOverrides: JSON.stringify([
            { type: 'day_of_week', daysOfWeek: [0], pricing: { hourly: { fourWheeler: { rate: 60 } } } },
          ]),
          slotOverrides: JSON.stringify([{ type: 'day_of_week', daysOfWeek: [0], totalSpots: 18 }]),
          pinkParking: 'true',
          parkingType: 'private',
          walkInReservePercent: '15',
        },
        photos: ['photo1.jpg'],
        protocol: 'https',
        host: 'example.com',
      });

      expect(saveSpy).toHaveBeenCalled();
      expect(res.data.title).toBe('City Center Lot');
      expect(res.data.discount).toBe(100); // clamped
      expect(res.data.pinkParking).toBe(true);
    });

    it('updateParkingSpace enforces authorization, handles date/override/reserve updates and removes overrides', async () => {
      const ownerId = oid();
      vi.spyOn(ParkingSpace, 'findById').mockResolvedValue(null);
      await expect(updateParkingSpace({ id: oid(), user: { _id: ownerId }, body: {} })).rejects.toMatchObject({
        status: 404,
      });

      const space = {
        _id: oid(),
        owner: ownerId,
        slotMode: 'none',
        registrationType: 'permanent',
        photos: ['old.jpg'],
        pricingOverrides: [
          {
            type: 'date_range',
            startDateTime: new Date('2026-10-20T00:00:00.000Z'),
            endDateTime: new Date('2026-10-20T23:59:59.999Z'),
          },
        ],
      };
      vi.spyOn(ParkingSpace, 'findById').mockResolvedValue(space);

      await expect(
        updateParkingSpace({ id: space._id, user: { _id: oid(), role: 'buyer' }, body: {} })
      ).rejects.toMatchObject({ status: 403 });

      await expect(
        updateParkingSpace({
          id: space._id,
          user: { _id: ownerId, role: 'seller' },
          body: { walkInReservePercent: 5 },
        })
      ).rejects.toMatchObject({ status: 400 });

      vi.spyOn(ParkingSpace, 'findByIdAndUpdate').mockResolvedValue({
        toObject: () => ({ _id: space._id, title: 'Updated', photos: ['old.jpg', 'new.jpg'] }),
      });

      // Add date-specific override + new photo
      const updated = await updateParkingSpace({
        id: space._id,
        user: { _id: ownerId, role: 'seller' },
        body: {
          date: '2026-10-25',
          overridePricing: { hourly: { fourWheeler: { rate: 80 } } },
          walkInReservePercent: 20,
          slotOverrides: [
            { startDateTime: '2026-11-01T00:00:00Z', endDateTime: '2026-11-02T00:00:00Z', totalSpots: 12 },
          ],
        },
        newPhotos: ['new.jpg'],
      });
      expect(updated.title).toBe('Updated');
      expect(updated.photos).toEqual(['old.jpg', 'new.jpg']);

      // Remove by removePricingDate + singular pricingOverride + permanent switch
      await updateParkingSpace({
        id: space._id,
        user: { _id: ownerId, role: 'seller' },
        body: {
          removePricingDate: '2026-10-20T12:00:00.000Z',
          registrationType: 'duration',
          startDateTime: '2026-12-01T00:00:00Z',
          endDateTime: '2026-12-30T00:00:00Z',
        },
      });
      await updateParkingSpace({
        id: space._id,
        user: { _id: ownerId, role: 'seller' },
        body: {
          registrationType: 'permanent',
          pricingOverride: JSON.stringify({ date: '2026-10-26', pricing: { hourly: { twoWheeler: { rate: 25 } } } }),
          pricingOverrides: [
            { type: 'date_range', date: '2026-10-27', pricing: { hourly: { twoWheeler: { rate: 30 } } } },
          ],
        },
      });

      // Invalid JSON & date checks
      await expect(
        updateParkingSpace({
          id: space._id,
          user: { _id: ownerId, role: 'seller' },
          body: { pricing: '{invalid' },
        })
      ).rejects.toMatchObject({ status: 400 });

      await expect(
        updateParkingSpace({
          id: space._id,
          user: { _id: ownerId, role: 'seller' },
          body: { date: 'not-a-date' },
        })
      ).rejects.toMatchObject({ status: 400 });

      await expect(
        updateParkingSpace({
          id: space._id,
          user: { _id: ownerId, role: 'seller' },
          body: { startDate: '2026-10-10', endDate: '2026-10-05' },
        })
      ).rejects.toMatchObject({ status: 400 });

      await expect(
        updateParkingSpace({
          id: space._id,
          user: { _id: ownerId, role: 'seller' },
          body: { slotOverrides: [{ startDateTime: 'bad', endDateTime: 'bad', totalSpots: 5 }] },
        })
      ).rejects.toMatchObject({ status: 400 });
    });

    it('updateReservePercent validates range, saves, and busts search cache', async () => {
      const ownerId = oid();
      const space = {
        _id: oid(),
        owner: ownerId,
        walkInReservePercent: 10,
        save: vi.fn().mockResolvedValue(true),
        toObject: () => ({ _id: 'p1', walkInReservePercent: 25, photos: [] }),
      };
      vi.spyOn(ParkingSpace, 'findById').mockResolvedValue(space);
      const bustSpy = vi.spyOn(parkingCacheService, 'bustParkingSearchCache').mockResolvedValue(true);

      await expect(
        updateReservePercent({ id: space._id, user: { _id: ownerId, role: 'seller' }, walkInReservePercent: 5 })
      ).rejects.toMatchObject({ status: 400 });

      const res = await updateReservePercent({
        id: space._id,
        user: { _id: ownerId, role: 'seller' },
        walkInReservePercent: 25,
      });
      expect(res.walkInReservePercent).toBe(25);
      expect(bustSpy).toHaveBeenCalledTimes(1);
    });

    it('deleteParkingSpace verifies ownership and soft-deletes space', async () => {
      const ownerId = oid();
      const space = {
        owner: ownerId,
        isDeleted: false,
        save: vi.fn().mockResolvedValue(true),
      };
      vi.spyOn(ParkingSpace, 'findById').mockResolvedValue(space);

      await expect(deleteParkingSpace({ id: oid(), user: { _id: oid() } })).rejects.toMatchObject({
        status: 403,
      });

      const res = await deleteParkingSpace({ id: oid(), user: { _id: ownerId } });
      expect(space.isDeleted).toBe(true);
      expect(space.deletedAt).toBeInstanceOf(Date);
      expect(res.message).toBe('Parking space removed');
    });
  });

  // ─── Queries: getParkingSpaceById & getMyParkingSpaces ─────────────────────

  describe('getParkingSpaceById & getMyParkingSpaces', () => {
    it('getParkingSpaceById returns space enriched with live availability and marks expired duration spaces offline', async () => {
      const id = oid();
      const space = {
        _id: id,
        title: 'Airport Lot',
        registrationType: 'duration',
        endDateTime: new Date(Date.now() - 60000),
        photos: ['a.jpg'],
        vehicleSpots: { twoWheeler: 5, fourWheeler: 10, heavyWheeler: 0 },
        pricing: { hourly: { fourWheeler: { rate: 40 } } },
      };

      vi.spyOn(ParkingSpace, 'findById').mockReturnValue({
        populate: vi.fn().mockReturnValue({ lean: vi.fn().mockResolvedValue(space) }),
      });
      vi.spyOn(ParkingSpace, 'findByIdAndUpdate').mockResolvedValue({});
      vi.spyOn(SystemConfigModule, 'getSystemConfigCached').mockResolvedValue(null);
      vi.spyOn(availabilityService, 'getAvailabilityForSpaces').mockResolvedValue(
        new Map([
          [
            String(id),
            {
              available: 7,
              vehicleAvailability: { twoWheeler: 3, fourWheeler: 4, heavyWheeler: 0 },
            },
          ],
        ])
      );

      const res = await getParkingSpaceById({ id, query: {} });
      expect(res.isOnline).toBe(false);
      expect(res.isExpired).toBe(true);
      expect(res.availableSpots).toBe(7);
      expect(res.availableVehicleSpots).toEqual({ twoWheeler: 3, fourWheeler: 4, heavyWheeler: 0 });
    });

    it('getMyParkingSpaces validates window query and enriches spaces with availMap and fallback math', async () => {
      const ownerId = oid();
      vi.spyOn(ParkingSpace, 'find').mockReturnValue({
        sort: vi.fn().mockReturnValue({ lean: vi.fn().mockResolvedValue([]) }),
      });

      await expect(
        getMyParkingSpaces({
          user: { _id: ownerId },
          query: { startTime: '2026-10-02', endTime: '2026-10-01' },
        })
      ).rejects.toMatchObject({ status: 400 });

      const id1 = oid();
      const id2 = oid();
      const spaces = [
        {
          _id: id1,
          totalSpots: 10,
          vehicleSpots: { twoWheeler: 4, fourWheeler: 6, heavyWheeler: 0 },
          photos: [],
        },
        {
          _id: id2,
          totalSpots: 8,
          registrationType: 'duration',
          endDateTime: new Date(Date.now() - 10000),
          photos: [],
        },
      ];

      vi.spyOn(ParkingSpace, 'find').mockReturnValue({
        sort: vi.fn().mockReturnValue({ lean: vi.fn().mockResolvedValue(spaces) }),
      });
      vi.spyOn(ParkingSpace, 'findByIdAndUpdate').mockResolvedValue({});
      vi.spyOn(SystemConfigModule, 'getSystemConfigCached').mockResolvedValue({
        walkInReservePercent: 15,
      });
      vi.spyOn(availabilityService, 'getAvailabilityForSpaces').mockResolvedValue(
        new Map([
          [
            String(id1),
            {
              capacity: 10,
              occupied: 2,
              reserved: 2,
              available: 6,
              walkInQuotaAvailable: 2,
              availableForWalkIn: 8,
              vehicleAvailability: { twoWheeler: 3, fourWheeler: 3, heavyWheeler: 0 },
            },
          ],
        ])
      );

      const res = await getMyParkingSpaces({ user: { _id: ownerId }, query: {} });
      expect(res).toHaveLength(2);
      expect(res[0].availableSpots).toBe(6);
      expect(res[1].isExpired).toBe(true);
      expect(res[1].reservedSpots).toBeGreaterThanOrEqual(1);

      // With startDate + endDate + vehicleType filtering
      const filtered = await getMyParkingSpaces({
        user: { _id: ownerId },
        query: { startDate: '2026-11-01', endDate: '2026-11-02', vehicleType: 'twoWheeler' },
      });
      expect(filtered).toHaveLength(2);

      await expect(
        getMyParkingSpaces({
          user: { _id: ownerId },
          query: { startDate: '2026-11-05', endDate: '2026-11-01' },
        })
      ).rejects.toMatchObject({ status: 400 });
    });
  });
});
