// backend/tests/unit/utils.test.js
import { describe, it, expect, vi } from 'vitest';
import ApiError from '../../utils/ApiError.js';
import { sendSuccess, sendError } from '../../utils/apiResponse.js';
import asyncHandler from '../../utils/asyncHandler.js';
import { toOperatorDTO, toOperatorSelfDTO } from '../../utils/operatorDto.js';
import { requestContext, getRequestContext } from '../../utils/requestContext.js';
import {
  isSlotElement,
  groupCount,
  slotLabel,
  SLOT_ELEMENT_TYPES,
  SLOT_VEHICLE_TYPES,
  VEHICLE_LABEL,
} from '../../utils/slotLabels.js';
import { elementBounds, findCrossTypeOverlaps } from '../../utils/layoutGeometry.js';
import logger from '../../utils/logger.js';
import { PassThrough } from 'stream';
import axios from 'axios';
import transporter from '../../config/mail.config.js';
import cloudinary from '../../config/cloudinary.js';
import * as emailUtils from '../../utils/email.js';
import { sendBulkSms } from '../../utils/sendBulkSms.js';
import { uploadBuffer } from '../../utils/uploadToCloudinary.js';
import { scheduleBookingEndReminders } from '../../utils/notificationScheduler.js';

describe('Utils Test Suite', () => {
  describe('ApiError', () => {
    it('should create an ApiError with defaults', () => {
      const err = new ApiError();
      expect(err.status).toBe(500);
      expect(err.message).toBe('Server Error');
      expect(err.name).toBe('ApiError');
      expect(err.errors).toBeUndefined();
    });

    it('should create an ApiError with custom status, message, and errors', () => {
      const validationErrors = [{ field: 'email', msg: 'Invalid' }];
      const err = new ApiError(400, 'Bad Request', validationErrors);
      expect(err.status).toBe(400);
      expect(err.message).toBe('Bad Request');
      expect(err.errors).toEqual(validationErrors);
      expect(err.stack).toBeDefined();
    });
  });

  describe('apiResponse', () => {
    it('should sendSuccess with default and custom status', () => {
      const res = {
        status: vi.fn().mockReturnThis(),
        json: vi.fn().mockReturnThis(),
      };

      sendSuccess(res);
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({});

      sendSuccess(res, 201, { data: 'created' });
      expect(res.status).toHaveBeenCalledWith(201);
      expect(res.json).toHaveBeenCalledWith({ data: 'created' });
    });

    it('should sendError in production and development environments', () => {
      const res = {
        status: vi.fn().mockReturnThis(),
        json: vi.fn().mockReturnThis(),
      };

      const originalEnv = process.env.NODE_ENV;
      process.env.NODE_ENV = 'production';

      sendError(res, 404, 'Not Found', new Error('Internal details'));
      expect(res.status).toHaveBeenCalledWith(404);
      expect(res.json).toHaveBeenCalledWith({
        message: 'Not Found',
        status: 404,
      });

      process.env.NODE_ENV = 'development';
      sendError(res, 500, 'Failed', new Error('Debug stack info'));
      expect(res.json).toHaveBeenCalledWith({
        message: 'Failed',
        status: 500,
        error: 'Debug stack info',
      });

      process.env.NODE_ENV = originalEnv;
    });
  });

  describe('asyncHandler', () => {
    it('should resolve and execute successful async middleware', async () => {
      const fn = vi.fn().mockResolvedValue('ok');
      const req = {};
      const res = {};
      const next = vi.fn();

      const wrapped = asyncHandler(fn);
      await wrapped(req, res, next);

      expect(fn).toHaveBeenCalledWith(req, res, next);
      expect(next).not.toHaveBeenCalled();
    });

    it('should catch rejection and forward to next()', async () => {
      const error = new Error('Async crash');
      const fn = vi.fn().mockRejectedValue(error);
      const req = {};
      const res = {};
      const next = vi.fn();

      const wrapped = asyncHandler(fn);
      wrapped(req, res, next);

      // Wait a tick for promise microtask queue
      await new Promise((r) => setTimeout(r, 10));

      expect(fn).toHaveBeenCalledWith(req, res, next);
      expect(next).toHaveBeenCalledWith(error);
    });
  });

  describe('operatorDto', () => {
    it('should map operator to OperatorDTO', () => {
      const op = {
        _id: 'op123',
        name: 'John Doe',
        username: 'johndoe',
        operatorProfile: {
          contactEmail: 'john@example.com',
          contactPhone: '9876543210',
          lastLoginAt: new Date('2026-01-01'),
          updatedAt: new Date('2026-01-02'),
          deactivatedAt: null,
          deactivationReason: null,
        },
        operatorPermissions: ['parking.operate'],
        isActive: true,
        mustChangePassword: false,
        createdAt: new Date('2026-01-01'),
      };

      const dto = toOperatorDTO(op);
      expect(dto.id).toBe('op123');
      expect(dto.name).toBe('John Doe');
      expect(dto.contactEmail).toBe('john@example.com');
      expect(dto.permissions).toEqual(['parking.operate']);
      expect(dto.isActive).toBe(true);
    });

    it('should map operator to OperatorDTO when operatorProfile is missing', () => {
      const op = {
        _id: 'op456',
        name: 'Jane',
        username: 'jane',
      };
      const dto = toOperatorDTO(op);
      expect(dto.id).toBe('op456');
      expect(dto.contactEmail).toBeNull();
      expect(dto.permissions).toEqual([]);
      expect(dto.isActive).toBe(false);
    });

    it('should map operator to OperatorSelfDTO with and without seller', () => {
      const op = {
        _id: 'op789',
        name: 'Operator Sam',
        username: 'sam',
        isActive: true,
        mustChangePassword: true,
        operatorPermissions: ['bookings.operate'],
      };

      const sellerObj = { _id: 'seller_001', name: 'Downtown Parking LLC' };
      const dtoWithSeller = toOperatorSelfDTO(op, sellerObj);
      expect(dtoWithSeller.role).toBe('operator');
      expect(dtoWithSeller.mustChangePassword).toBe(true);
      expect(dtoWithSeller.seller).toEqual({ id: 'seller_001', name: 'Downtown Parking LLC' });

      const dtoWithoutSeller = toOperatorSelfDTO(op, null);
      expect(dtoWithoutSeller.seller).toBeNull();
    });
  });

  describe('requestContext', () => {
    it('should return null outside of an active AsyncLocalStorage run', () => {
      expect(getRequestContext()).toBeNull();
    });

    it('should return store context within an active AsyncLocalStorage run', () => {
      const contextData = { operatorId: 'op_1', sellerId: 'seller_1' };
      requestContext.run(contextData, () => {
        expect(getRequestContext()).toEqual(contextData);
      });
      expect(getRequestContext()).toBeNull();
    });
  });

  describe('slotLabels', () => {
    it('should verify constants', () => {
      expect(SLOT_ELEMENT_TYPES).toEqual(['slotStrip', 'slotArc', 'slotGrid', 'slot']);
      expect(SLOT_VEHICLE_TYPES).toEqual(['twoWheeler', 'fourWheeler', 'heavyWheeler']);
      expect(VEHICLE_LABEL.twoWheeler).toBe('2-Wheeler');
      expect(VEHICLE_LABEL.fourWheeler).toBe('4-Wheeler');
      expect(VEHICLE_LABEL.heavyWheeler).toBe('Heavy');
    });

    it('should identify valid slot elements', () => {
      expect(isSlotElement(null)).toBe(false);
      expect(isSlotElement({ type: 'wall' })).toBe(false);
      expect(isSlotElement({ type: 'slotStrip' })).toBe(false);
      expect(isSlotElement({ type: 'slotStrip', slotGroup: { count: 10 } })).toBe(true);
      expect(isSlotElement({ type: 'slotGrid', slotGroup: { rows: 2, cols: 5 } })).toBe(true);
    });

    it('should compute groupCount accurately for single slot, strip, and grid', () => {
      expect(groupCount({ type: 'slot', slotGroup: {} })).toBe(1);
      expect(groupCount({ type: 'slotStrip', slotGroup: { count: 12 } })).toBe(12);
      expect(groupCount({ type: 'slotStrip', slotGroup: { count: -5 } })).toBe(0);
      expect(groupCount({ type: 'slotGrid', slotGroup: { rows: 3, cols: 4 } })).toBe(12);
      expect(groupCount({ type: 'slotGrid', slotGroup: {} })).toBe(0);
    });

    it('should format slot labels with prefix, padding, and custom label', () => {
      // Custom label
      expect(slotLabel({ customLabel: 'VIP-01' }, 0)).toBe('VIP-01');

      // Standard sequence
      expect(slotLabel({ start: 1, pad: 3, prefix: 'A', separator: '-' }, 0)).toBe('A-001');
      expect(slotLabel({ start: 1, pad: 3, prefix: 'A', separator: '-' }, 9)).toBe('A-010');

      // No prefix
      expect(slotLabel({ start: 10, pad: 2 }, 0)).toBe('10');
      expect(slotLabel(null, 5)).toBe('06');
    });
  });

  describe('layoutGeometry', () => {
    it('should calculate axis-aligned element bounds for rect, arc, and polygon points', () => {
      // Standard rect
      const rect = { x: 10, y: 20, w: 100, h: 50 };
      expect(elementBounds(rect)).toEqual({ x1: 10, y1: 20, x2: 110, y2: 70 });

      // Arc
      const arc = { type: 'slotArc', x: 50, y: 50, outerRadius: 30 };
      expect(elementBounds(arc)).toEqual({ x1: 20, y1: 20, x2: 80, y2: 80 });

      // Polygon points
      const poly = { x: 0, y: 0, points: [0, 0, 40, 0, 40, 20, 0, 20] };
      expect(elementBounds(poly)).toEqual({ x1: 0, y1: 0, x2: 40, y2: 20 });

      // Rotated element
      const rotated = { x: 0, y: 0, w: 20, h: 20, rotation: 45 };
      const bounds = elementBounds(rotated);
      expect(bounds.x1).toBeLessThan(0);
      expect(bounds.x2).toBeGreaterThan(20);
    });

    it('should detect cross-type overlapping slot groups on the same level', () => {
      const levelElements = [
        {
          id: 'grp1',
          type: 'slotStrip',
          x: 10,
          y: 10,
          w: 50,
          h: 50,
          slotGroup: { vehicleType: 'fourWheeler', prefix: 'A' },
        },
        {
          id: 'grp2',
          type: 'slotStrip',
          x: 20,
          y: 20,
          w: 50,
          h: 50,
          slotGroup: { vehicleType: 'twoWheeler', prefix: 'B' },
        },
      ];

      const conflicts = findCrossTypeOverlaps(levelElements);
      expect(conflicts.length).toBe(1);
      expect(conflicts[0].aId).toBe('grp1');
      expect(conflicts[0].bId).toBe('grp2');
      expect(conflicts[0].aType).toBe('fourWheeler');
      expect(conflicts[0].bType).toBe('twoWheeler');
    });

    it('should not flag overlaps when vehicle types match or elements do not intersect', () => {
      const sameTypeElements = [
        {
          id: 'grp1',
          type: 'slotStrip',
          x: 10,
          y: 10,
          w: 50,
          h: 50,
          slotGroup: { vehicleType: 'fourWheeler', prefix: 'A' },
        },
        {
          id: 'grp2',
          type: 'slotStrip',
          x: 20,
          y: 20,
          w: 50,
          h: 50,
          slotGroup: { vehicleType: 'fourWheeler', prefix: 'A2' },
        },
      ];
      expect(findCrossTypeOverlaps(sameTypeElements)).toEqual([]);

      const nonOverlappingElements = [
        {
          id: 'grp1',
          type: 'slotStrip',
          x: 10,
          y: 10,
          w: 20,
          h: 20,
          slotGroup: { vehicleType: 'fourWheeler', prefix: 'A' },
        },
        {
          id: 'grp2',
          type: 'slotStrip',
          x: 200,
          y: 200,
          w: 20,
          h: 20,
          slotGroup: { vehicleType: 'twoWheeler', prefix: 'B' },
        },
      ];
      expect(findCrossTypeOverlaps(nonOverlappingElements)).toEqual([]);
    });
  });

  describe('logger', () => {
    it('should log info, warn, error without throwing', () => {
      const infoSpy = vi.spyOn(logger.pino, 'info').mockImplementation(() => {});
      const warnSpy = vi.spyOn(logger.pino, 'warn').mockImplementation(() => {});
      const errorSpy = vi.spyOn(logger.pino, 'error').mockImplementation(() => {});

      logger.info('Info test', { detail: 1 });
      logger.warn('Warn test');
      logger.error('Error test', 'string meta');

      expect(infoSpy).toHaveBeenCalled();
      expect(warnSpy).toHaveBeenCalled();
      expect(errorSpy).toHaveBeenCalled();

      infoSpy.mockRestore();
      warnSpy.mockRestore();
      errorSpy.mockRestore();
    });

    it('should log debug messages when in development mode', () => {
      const debugSpy = vi.spyOn(logger.pino, 'debug').mockImplementation(() => {});
      const origEnv = process.env.NODE_ENV;

      process.env.NODE_ENV = 'development';
      logger.debug('Debug msg');
      expect(debugSpy).toHaveBeenCalled();

      process.env.NODE_ENV = 'production';
      debugSpy.mockClear();
      logger.debug('Debug msg ignored in prod');
      expect(debugSpy).not.toHaveBeenCalled();

      process.env.NODE_ENV = origEnv;
      debugSpy.mockRestore();
    });
  });

  describe('email.js', () => {
    it('should format and send verification, reset, and notification emails', async () => {
      const sendMailSpy = vi.spyOn(transporter, 'sendMail').mockResolvedValue({ messageId: 'msg_123' });

      await emailUtils.sendVerificationEmail('test@example.com', 'tok_verify_123');
      expect(sendMailSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          to: 'test@example.com',
          subject: 'Verify Your Email Address',
        })
      );

      await emailUtils.sendPasswordResetEmail('reset@example.com', 'tok_reset_456');
      expect(sendMailSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          to: 'reset@example.com',
          subject: 'Password Reset Request',
        })
      );

      await emailUtils.sendNotification('notify@example.com', 'Alert', 'Car arrived');
      expect(sendMailSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          to: 'notify@example.com',
          subject: 'Alert',
          text: 'Car arrived',
        })
      );

      sendMailSpy.mockRestore();
    });
  });

  describe('sendBulkSms.js', () => {
    it('should validate phone and dispatch SMS via axios', async () => {
      // Missing env vars should throw and return false
      const origUser = process.env.SMS_GATEWAY_USER;
      delete process.env.SMS_GATEWAY_USER;
      expect(await sendBulkSms('9876543210', '123456')).toBe(false);

      // Set env vars
      process.env.SMS_GATEWAY_USER = 'test_user';
      process.env.SMS_GATEWAY_PASSWORD = 'test_password';

      const axiosSpy = vi.spyOn(axios, 'get').mockResolvedValue({ data: { status: 'success' } });

      const ok = await sendBulkSms('9876543210', '654321');
      expect(ok).toBe(true);
      expect(axiosSpy).toHaveBeenCalledWith(
        expect.stringContaining('bulksms'),
        expect.objectContaining({
          params: expect.objectContaining({
            number: '919876543210',
          }),
        })
      );

      // Invalid number
      expect(await sendBulkSms('', '123')).toBe(false);

      axiosSpy.mockRestore();
      if (origUser) process.env.SMS_GATEWAY_USER = origUser;
    });
  });

  describe('uploadToCloudinary.js', () => {
    it('should reject when no buffer is provided', async () => {
      await expect(uploadBuffer(null)).rejects.toThrow('No image buffer provided');
    });

    it('should stream buffer to cloudinary upload_stream', async () => {
      const mockUploadStream = vi.fn().mockImplementation((options, callback) => {
        const stream = new PassThrough();
        setTimeout(() => callback(null, { secure_url: 'https://cloudinary.com/test.jpg' }), 10);
        return stream;
      });

      vi.spyOn(cloudinary.uploader, 'upload_stream').mockImplementation(mockUploadStream);

      const buffer = Buffer.from('image_bytes_here');
      const result = await uploadBuffer(buffer, 'test_folder');
      expect(result.secure_url).toBe('https://cloudinary.com/test.jpg');
    });
  });

  describe('notificationScheduler.js', () => {
    it('should return immediately when booking is invalid or ended in the past', async () => {
      expect(() => scheduleBookingEndReminders(null)).not.toThrow();
      expect(() => scheduleBookingEndReminders({ user: 'u1', endTime: new Date(Date.now() - 10000) })).not.toThrow();
    });
  });

  describe('generateInvovicePdf.js', () => {
    it('should generate invoice PDF and upload to Cloudinary', async () => {
      const { generateInvoicePdf } = await import('../../utils/generateInvovicePdf.js');

      const mockUploadStream = vi.fn().mockImplementation((options, callback) => {
        const stream = new PassThrough();
        setTimeout(() => callback(null, { secure_url: 'https://cloudinary.com/invoice.pdf' }), 20);
        return stream;
      });

      vi.spyOn(cloudinary.uploader, 'upload_stream').mockImplementation(mockUploadStream);

      const mockBooking = {
        _id: 'booking_pdf_123',
        invoiceNumber: 'INV-2026-001',
        startTime: new Date('2026-06-01T10:00:00Z'),
        endTime: new Date('2026-06-01T12:00:00Z'),
        basePrice: 100,
        convenienceFee: 10,
        handlingFee: 5,
        lateFee: 0,
        discountAmount: 15,
        totalPrice: 100,
        user: { name: 'Customer One', email: 'cust@example.com', phone: '9876543210' },
        vehicleNumber: 'KA01AB1234',
        vehicleType: 'fourWheeler',
        parkingSpace: {
          title: 'Central Garage',
          address: { street: 'Main St', city: 'Bengaluru' },
        },
        payment: { method: 'Razorpay', id: 'pay_123' },
      };

      const url = await generateInvoicePdf(mockBooking);
      expect(url).toBe('https://cloudinary.com/invoice.pdf');
    });
  });
});
