// backend/tests/unit/models.test.js
import { describe, it, expect, vi, beforeEach } from 'vitest';
import mongoose from 'mongoose';
import User from '../../models/User.js';
import Booking from '../../models/Booking.js';
import { Coupon } from '../../models/coupon.model.js';
import { AuditLog } from '../../models/AuditLog.js';
import RevenueConfig from '../../models/RevenueConfig.js';
import SystemConfig from '../../models/SystemConfig.js';
import CaptainProfile from '../../models/CaptainProfile.model.js';
import { Message } from '../../models/Message.js';
import { ParkingLayout } from '../../models/ParkingLayout.js';
import { ParkingSlot } from '../../models/ParkingSlot.js';
import { SlotBlock } from '../../models/SlotBlock.js';
import { requestContext } from '../../utils/requestContext.js';

describe('Models Test Suite', () => {
  describe('User Model', () => {
    it('should hash password on save and verify with comparePassword', async () => {
      const user = new User({
        name: 'Model User',
        email: `model_${Date.now()}@example.com`,
        password: 'plainSecretPassword123',
      });

      await user.save();

      expect(user.password).not.toBe('plainSecretPassword123');
      expect(user.password).toMatch(/^\$2[aby]\$/);

      const isMatch = await user.comparePassword('plainSecretPassword123');
      expect(isMatch).toBe(true);

      const isWrongMatch = await user.comparePassword('wrongPassword');
      expect(isWrongMatch).toBe(false);
    });

    it('should checkAndRestoreStatus when disabledUntil date has passed', async () => {
      const pastDate = new Date(Date.now() - 10000);
      const user = new User({
        name: 'Disabled User',
        email: `disabled_${Date.now()}@example.com`,
        password: 'password123',
        isActive: false,
        disabledUntil: pastDate,
        disableReason: 'Temporary freeze',
      });

      const wasRestored = user.checkAndRestoreStatus();
      expect(wasRestored).toBe(true);
      expect(user.isActive).toBe(true);
      expect(user.disabledUntil).toBeNull();
      expect(user.disableReason).toBeNull();

      // Calling again when already active
      expect(user.checkAndRestoreStatus()).toBe(false);
    });

    it('should reject duplicate vehicle license plates in pre-save hook', async () => {
      const user = new User({
        name: 'Vehicle Dup User',
        email: `veh_dup_${Date.now()}@example.com`,
        password: 'password123',
        vehicles: [
          {
            licensePlate: 'MH 01 AB 1234',
            make: 'Honda',
            model: 'City',
            year: 2022,
            vehicleType: 'fourWheeler',
          },
          {
            licensePlate: 'mh01ab1234',
            make: 'Honda',
            model: 'City',
            year: 2022,
            vehicleType: 'fourWheeler',
          },
        ],
      });

      await expect(user.save()).rejects.toThrow(
        'Duplicate vehicle number not allowed in same account'
      );
    });

    it('should allow unique vehicle license plates and skip password hash when unchanged', async () => {
      const user = new User({
        name: 'Vehicle Ok User',
        email: `veh_ok_${Date.now()}@example.com`,
        password: 'password123',
        vehicles: [
          {
            licensePlate: 'MH 01 AB 1234',
            make: 'Honda',
            model: 'City',
            year: 2022,
            vehicleType: 'fourWheeler',
          },
          {
            licensePlate: 'MH 02 CD 5678',
            make: 'Hyundai',
            model: 'i20',
            year: 2023,
            vehicleType: 'fourWheeler',
          },
        ],
      });

      await user.save();
      expect(user.vehicles.length).toBe(2);

      const origHashedPassword = user.password;
      user.name = 'Updated Name';
      await user.save();
      expect(user.password).toBe(origHashedPassword);
    });
  });

  describe('Booking Model', () => {
    it('should generate financial breakdown accurately via getFinancialBreakdown()', () => {
      const booking = new Booking({
        totalPrice: 1000,
        status: 'confirmed',
      });

      const fb = booking.getFinancialBreakdown();
      expect(fb).toBeDefined();
      expect(fb.customerPaid).toBe(1000);
      expect(fb.platformCommission).toBeGreaterThanOrEqual(0);
      expect(fb.vendorNetEarning).toBeGreaterThanOrEqual(0);
      expect(fb.customerPaid).toBe(fb.platformCommission + fb.vendorNetEarning);
    });

    it('should return existing financialBreakdown if present', () => {
      const existingFb = {
        vendorNetEarning: 850,
        customerPaid: 1000,
        platformCommission: 150,
      };
      const booking = new Booking({
        totalPrice: 1000,
        status: 'confirmed',
        financialBreakdown: existingFb,
      });

      expect(booking.getFinancialBreakdown()).toMatchObject(existingFb);
    });

    it('should calculate 0 commission for cash payments in fallback financialBreakdown', () => {
      const booking = new Booking({
        totalPrice: 500,
        paymentMethod: 'cash',
        status: 'completed',
      });

      const fb = booking.getFinancialBreakdown();
      expect(fb.platformCommission).toBe(0);
      expect(fb.vendorNetEarning).toBe(500);
    });
  });

  describe('Coupon Model', () => {
    const now = new Date();
    const yesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    const tomorrow = new Date(now.getTime() + 24 * 60 * 60 * 1000);

    it('should validate active date range with isValidNow', () => {
      const activeCoupon = new Coupon({
        code: 'ACTIVE50',
        discountType: 'percentage',
        discountValue: 10,
        validFrom: yesterday,
        validTill: tomorrow,
        isActive: true,
      });
      expect(activeCoupon.isValidNow()).toBe(true);

      const expiredCoupon = new Coupon({
        code: 'EXPIRED',
        discountType: 'percentage',
        discountValue: 10,
        validFrom: new Date('2020-01-01'),
        validTill: new Date('2020-01-02'),
        isActive: true,
      });
      expect(expiredCoupon.isValidNow()).toBe(false);
    });

    it('should check vehicle usage history with isUsedByVehicle', () => {
      const coupon = new Coupon({
        code: 'VEHICLE10',
        discountType: 'flat',
        discountValue: 50,
        validFrom: yesterday,
        validTill: tomorrow,
        usedBy: [{ vehicleNumber: 'KA01AB1234' }],
      });

      expect(coupon.isUsedByVehicle('KA01AB1234')).toBe(true);
      expect(coupon.isUsedByVehicle('ka01ab1234')).toBe(true); // Case-insensitive check
      expect(coupon.isUsedByVehicle('DL02CD5678')).toBe(false);
    });

    it('should check usage limits and throw proper errors on validateCoupon', () => {
      const coupon = new Coupon({
        code: 'LIMITED',
        discountType: 'flat',
        discountValue: 50,
        minimumOrderAmount: 200,
        usageLimit: 5,
        usedCount: 5,
        validFrom: yesterday,
        validTill: tomorrow,
        isActive: true,
        usedBy: [{ vehicleNumber: 'MH01AA1111' }],
      });

      expect(coupon.isUsageLimitReached()).toBe(true);

      // Already used
      expect(() => coupon.validateCoupon('MH01AA1111', 500)).toThrow('Coupon already used for this vehicle');

      // Limit reached
      expect(() => coupon.validateCoupon('MH02BB2222', 500)).toThrow('Coupon usage limit reached');

      // Reset count but fail minimum amount
      coupon.usedCount = 2;
      expect(() => coupon.validateCoupon('MH02BB2222', 150)).toThrow('Minimum order amount is');

      // Valid
      expect(coupon.validateCoupon('MH02BB2222', 300)).toBe(true);
    });

    it('should calculate discount correctly for percentage and flat types', () => {
      const pctCoupon = new Coupon({
        code: 'PCT20',
        discountType: 'percentage',
        discountValue: 20,
        maxDiscountAmount: 50,
        validFrom: yesterday,
        validTill: tomorrow,
      });

      // 20% of 200 = 40 (under 50 cap)
      expect(pctCoupon.calculateDiscount(200)).toBe(40);

      // 20% of 500 = 100, but capped at 50
      expect(pctCoupon.calculateDiscount(500)).toBe(50);

      const flatCoupon = new Coupon({
        code: 'FLAT75',
        discountType: 'flat',
        discountValue: 75,
        validFrom: yesterday,
        validTill: tomorrow,
      });

      expect(flatCoupon.calculateDiscount(300)).toBe(75);
    });
  });

  describe('CaptainProfile Model', () => {
    const validCaptainParams = (overrides = {}) => ({
      user: new mongoose.Types.ObjectId(),
      name: 'Captain John',
      email: `captain_${Date.now()}@example.com`,
      phone: '9876543210',
      picture: 'https://example.com/pic.jpg',
      addressAsPerAadhar: {
        address: '123 Main St',
        state: 'Maharashtra',
        city: 'Mumbai',
        pinCode: '400001',
      },
      aadharNumber: '123456789012',
      documents: {
        aadharFront: 'https://example.com/front.jpg',
        aadharBack: 'https://example.com/back.jpg',
      },
      acceptedTerms: true,
      businessType: 'unregistered',
      bankDetails: {
        accountHolderName: 'Captain John',
        bankName: 'HDFC Bank',
        accountNumber: '123456789',
        ifscCode: 'HDFC0001234',
      },
      parkName: 'Johns Parking',
      address: {
        fullAddress: '456 Side Ave',
        state: 'Maharashtra',
        city: 'Mumbai',
        pinCode: '400001',
      },
      ...overrides,
    });

    it('should validate and save an unregistered business, generating userCode', async () => {
      const profile = new CaptainProfile(validCaptainParams());
      await profile.save();

      expect(profile.userCode).toBeDefined();
      expect(profile.userCode).toMatch(/^captainjohn\d{4}$/);
    });

    it('should reject unregistered business if parkName or address is missing', async () => {
      const profile = new CaptainProfile(validCaptainParams({ parkName: null }));
      await expect(profile.save()).rejects.toThrow('Parking name and address required');
    });

    it('should reject registered business without GST number', async () => {
      const profile = new CaptainProfile(
        validCaptainParams({
          businessType: 'registered',
          gstDetails: { gstNumber: null },
        })
      );
      await expect(profile.save()).rejects.toThrow('GST details required for registered business');
    });

    it('should reject registered business with GST number but missing parking details', async () => {
      const profile = new CaptainProfile(
        validCaptainParams({
          businessType: 'registered',
          gstDetails: { gstNumber: '27AAAAA0000A1Z5' },
          parkName: null,
        })
      );
      await expect(profile.save()).rejects.toThrow(
        'Parking details also required for registered business'
      );
    });

    it('should save registered business with GST number and parking details', async () => {
      const profile = new CaptainProfile(
        validCaptainParams({
          businessType: 'registered',
          gstDetails: {
            gstNumber: '27AAAAA0000A1Z5',
            gstRegisteredNumber: 'REG123',
            gstEmail: 'gst@business.com',
            gstAddress: 'Business Towers',
          },
        })
      );
      await profile.save();
      expect(profile.userCode).toBeDefined();
    });
  });

  describe('Message Model', () => {
    it('should reject message without ticketId, sessionId, or bookingChatId', async () => {
      const msg = new Message({
        senderRole: 'buyer',
        senderName: 'Buyer Bob',
        message: 'Hello there',
      });

      await expect(msg.validate()).rejects.toThrow(
        'Either ticketId, sessionId, or bookingChatId is required'
      );
    });

    it('should validate message when ticketId is provided', async () => {
      const msg = new Message({
        ticketId: new mongoose.Types.ObjectId(),
        senderRole: 'buyer',
        senderName: 'Buyer Bob',
        message: 'Need help with booking',
      });

      await expect(msg.validate()).resolves.toBeUndefined();
      expect(msg.type).toBe('text');
      expect(msg.isDeleted).toBe(false);
    });
  });

  describe('ParkingLayout & ParkingSlot & SlotBlock Models', () => {
    it('should initialize ParkingLayout with default level canvas settings', () => {
      const spaceId = new mongoose.Types.ObjectId();
      const layout = new ParkingLayout({
        parkingSpace: spaceId,
        draft: {
          levels: [{ id: 'lvl-1', name: 'Ground Floor' }],
        },
      });

      expect(layout.parkingSpace).toEqual(spaceId);
      expect(layout.draft.levels[0].canvas.width).toBe(1600);
      expect(layout.draft.levels[0].canvas.height).toBe(1000);
      expect(layout.draft.levels[0].order).toBe(0);
      expect(layout.draft.levels[0].elements).toEqual([]);
    });

    it('should validate ParkingSlot and SlotBlock schemas correctly', async () => {
      const spaceId = new mongoose.Types.ObjectId();
      const slot = new ParkingSlot({
        parkingSpace: spaceId,
        key: 'elem-1:0',
        levelId: 'lvl-1',
        levelName: 'Ground',
        groupId: 'elem-1',
        index: 0,
        label: 'A-01',
        code: 'L1-A-01',
        vehicleType: 'fourWheeler',
      });

      await slot.validate();
      expect(slot.isActive).toBe(true);
      expect(slot.tags).toEqual([]);

      const block = new SlotBlock({
        parkingSpace: spaceId,
        slot: slot._id,
        vehicleType: 'fourWheeler',
        start: new Date(),
        end: new Date(Date.now() + 3600000),
      });

      await block.validate();
      expect(block.slot).toEqual(slot._id);
    });
  });

  describe('AuditLog Model', () => {
    it('should stamp operator and seller ID from requestContext on validate hook', async () => {
      const operatorId = new mongoose.Types.ObjectId();
      const sellerId = new mongoose.Types.ObjectId();
      const entityId = new mongoose.Types.ObjectId();

      await requestContext.run({ operatorId, sellerId }, async () => {
        const log = new AuditLog({
          entityType: 'parking',
          entityId,
          action: 'UPDATE_SLOTS',
          source: 'api',
        });

        await log.validate();

        expect(log.actor.operatorId.toString()).toBe(operatorId.toString());
        expect(log.actor.sellerId.toString()).toBe(sellerId.toString());
      });
    });
  });

  describe('RevenueConfig & SystemConfig Models', () => {
    it('should enforce defaults and schema constraints on RevenueConfig', async () => {
      const revConfig = new RevenueConfig({
        scope: 'global',
        commissionRule: {
          type: 'percentage',
          value: 10,
        },
      });

      await revConfig.validate();
      expect(revConfig.scope).toBe('global');
      expect(revConfig.commissionRule.value).toBe(10);
      expect(revConfig.withdrawalRule.settlementCycle).toBe('weekly');
    });

    it('should enforce defaults on SystemConfig and handle caching helpers', async () => {
      const sysConfig = new SystemConfig({
        globalWalkInReservePercent: 15,
      });

      await sysConfig.validate();
      expect(sysConfig.globalWalkInReservePercent).toBe(15);
      expect(sysConfig.globalWalkInReserveMinSlots).toBe(1);

      const { getSystemConfigCached, invalidateSystemConfigCache } = await import('../../models/SystemConfig.js');

      invalidateSystemConfigCache();
      const config1 = await getSystemConfigCached();
      const config2 = await getSystemConfigCached();
      expect(config1).toEqual(config2);
      invalidateSystemConfigCache();
    });
  });
});
