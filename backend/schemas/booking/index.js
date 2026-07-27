import { z } from 'zod';
import { objectIdSchema } from '../common/objectId.js';
import { vehicleNumberSchema } from '../common/vehicle.js';
import { positiveAmountSchema } from '../common/amount.js';

export const holdSlotSchema = z.object({
  spaceId: objectIdSchema,
  slotIndex: z.coerce.number().int().nonnegative(),
  date: z.string().min(1, { message: 'Date is required' }),
  hours: z.coerce.number().positive()
}).strict();

export const releaseSlotSchema = z.object({
  id: objectIdSchema
});

export const createBookingSchema = z.object({
  spaceId: objectIdSchema,
  spaceName: z.string().min(1, { message: 'Space Name is required' }),
  slotIndex: z.coerce.number().int().nonnegative(),
  date: z.string().min(1, { message: 'Date is required' }),
  startTime: z.string().min(1, { message: 'Start time is required' }),
  endTime: z.string().min(1, { message: 'End time is required' }),
  paymentMethod: z.string().min(1, { message: 'Payment method is required' }),
  amount: positiveAmountSchema,
  vehicleNumber: vehicleNumberSchema
}).strict();

export const createWalkInSchema = z.object({
  spaceId: objectIdSchema,
  vehicleNumber: vehicleNumberSchema,
  checkinTime: z.string().min(1, { message: 'Checkin time is required' }),
  expectedHours: z.coerce.number().positive()
}).strict();

export const generateOtpSchema = z.object({
  id: objectIdSchema
});

export const verifyOtpSchema = z.object({
  body: z.object({
    otp: z.string().length(6, { message: 'OTP must be exactly 6 characters' })
  }).strict(),
  params: z.object({
    id: objectIdSchema
  }).strict()
});

export const verifySecondOtpSchema = z.object({
  body: z.object({
    otp: z.string().length(6, { message: 'OTP must be exactly 6 characters' })
  }).strict(),
  params: z.object({
    id: objectIdSchema
  }).strict()
});

export const getSellerCheckoutReadinessSchema = z.object({
  id: objectIdSchema
});

export const updateBookingStatusSchema = z.object({
  body: z.object({
    status: z.enum(['pending', 'accepted', 'rejected', 'confirmed', 'active', 'completed', 'cancelled', 'overdue'])
  }).strict(),
  params: z.object({
    id: objectIdSchema
  }).strict()
});

export const deleteBookingSchema = z.object({
  body: z.object({
    refundPercent: z.coerce.number().min(0).max(100).optional()
  }).strict(),
  params: z.object({
    bookingId: objectIdSchema
  }).strict()
});

export const extendBookingSchema = z.object({
  body: z.object({
    hours: z.coerce.number().positive(),
    amount: positiveAmountSchema
  }).strict(),
  params: z.object({
    id: objectIdSchema
  }).strict()
});

export const updatePaymentStatusSchema = z.object({
  body: z.object({
    paymentStatus: z.enum(['pending', 'paid', 'failed', 'refunded'])
  }).strict(),
  params: z.object({
    id: objectIdSchema
  }).strict()
});

export const addVehicleSchema = z.object({
  make: z.string().min(1, { message: 'Make is required' }),
  model: z.string().min(1, { message: 'Model is required' }),
  year: z.coerce.number().int().min(1900).max(new Date().getFullYear() + 2),
  licensePlate: vehicleNumberSchema,
  chassisNumber: z.string().optional(),
  registrationDate: z.string().optional(),
  vehicleType: z.string().min(1, { message: 'Vehicle Type is required' })
}).strict();

export const deleteVehicleSchema = z.object({
  vehicleId: objectIdSchema
});

export const passCheckSchema = z.object({
  passId: objectIdSchema
}).strict();

export const getPassHistorySchema = z.object({
  id: objectIdSchema
});

export const getBookingByIdSchema = z.object({
  id: objectIdSchema
});
