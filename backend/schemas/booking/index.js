import { z } from 'zod';
import { objectIdSchema } from '../common/objectId.js';
import { vehicleNumberSchema } from '../common/vehicle.js';
import { positiveAmountSchema } from '../common/amount.js';

export const holdSlotBodySchema = z.object({
  parkingSpaceId: objectIdSchema,
  vehicleType: z.enum(['twoWheeler', 'fourWheeler', 'heavyWheeler']),
  startTime: z.string().min(1, { message: 'Start time is required' }),
  endTime: z.string().min(1, { message: 'End time is required' })
}).strict();

export const releaseSlotParamsSchema = z.object({
  id: objectIdSchema
});

export const createBookingBodySchema = z.object({
  parkingSpaceId: objectIdSchema,
  userId: z.string().optional(),
  startTime: z.string().min(1, { message: 'Start time is required' }),
  endTime: z.string().min(1, { message: 'End time is required' }),
  vehicleNumber: vehicleNumberSchema,
  vehicleType: z.enum(['twoWheeler', 'fourWheeler', 'heavyWheeler']),
  vehicleModel: z.string().optional(),
  contactNumber: z.string().optional(),
  chassisNumber: z.string().optional(),
  durationType: z.enum(['hourly', 'day', 'pass']).optional(),
  passType: z.enum(['weekly', 'monthly']).optional(),
  status: z.string().optional(),
  reservationId: objectIdSchema.optional()
}).strict();

export const createWalkInBodySchema = z.object({
  parkingSpaceId: objectIdSchema,
  customerName: z.string().optional(),
  mobileNumber: z.string().min(1, { message: 'Mobile number is required' }),
  startTime: z.string().optional(),
  endTime: z.string().optional(),
  paymentMode: z.enum(['pay_in', 'pay_out']).optional(),
  vehicleNumber: z.string().optional(),
  vehicleType: z.enum(['twoWheeler', 'fourWheeler', 'heavyWheeler']),
  durationType: z.enum(['hourly', 'day', 'pass']),
  passType: z.enum(['weekly', 'monthly']).optional(),
  vehicleModel: z.string().optional(),
  chassisNumber: z.string().optional(),
  autoGenerateOtp: z.boolean().optional()
}).strict();

export const generateOtpParamsSchema = z.object({
  id: objectIdSchema
});

export const verifyOtpSchema = z.object({
  body: z.object({
    otp: z.union([z.string(), z.number()]).transform(val => String(val)).refine(val => val.length === 6, { message: 'OTP must be exactly 6 characters' })
  }).strict(),
  params: z.object({
    id: objectIdSchema
  }).strict()
});

export const verifySecondOtpSchema = z.object({
  body: z.object({
    otp: z.union([z.string(), z.number()]).transform(val => String(val)).refine(val => val.length === 6, { message: 'OTP must be exactly 6 characters' })
  }).strict(),
  params: z.object({
    id: objectIdSchema
  }).strict()
});

export const getSellerCheckoutReadinessParamsSchema = z.object({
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

export const addVehicleBodySchema = z.object({
  make: z.string().min(1, { message: 'Make is required' }),
  model: z.string().min(1, { message: 'Model is required' }),
  year: z.coerce.number().int().min(1900).max(new Date().getFullYear() + 2),
  licensePlate: vehicleNumberSchema,
  chassisNumber: z.string().optional(),
  registrationDate: z.string().optional(),
  vehicleType: z.string().min(1, { message: 'Vehicle Type is required' })
}).strict();

export const deleteVehicleParamsSchema = z.object({
  vehicleId: objectIdSchema
});

export const passCheckBodySchema = z.object({
  bookingId: objectIdSchema,
  passCode: z.string().min(1, { message: 'Pass code is required' })
}).strict();

export const getPassHistoryParamsSchema = z.object({
  id: objectIdSchema
});

export const getBookingByIdParamsSchema = z.object({
  id: objectIdSchema
});

export const forceCheckoutParamsSchema = z.object({
  id: objectIdSchema
});
