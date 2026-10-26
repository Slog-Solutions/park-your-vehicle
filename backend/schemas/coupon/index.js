import { z } from 'zod';
import { objectIdSchema } from '../common/objectId.js';
import { vehicleNumberSchema } from '../common/vehicle.js';

export const applyCouponSchema = z.object({
  code: z.string().min(1, { message: 'Coupon code is required' }),
  vehicleNumber: vehicleNumberSchema,
  spaceId: objectIdSchema
}).strict();

export const createCouponSchema = z.object({
  code: z.string().min(1, { message: 'Coupon code is required' }),
  discountType: z.enum(['percentage', 'flat']),
  discountValue: z.coerce.number().positive(),
  minAmount: z.coerce.number().nonnegative().optional(),
  maxDiscount: z.coerce.number().positive().optional(),
  expiryDate: z.string().optional(),
  active: z.coerce.boolean().optional()
}).strict();

export const updateCouponSchema = z.object({
  body: createCouponSchema.partial(),
  params: z.object({
    id: objectIdSchema
  }).strict()
});

export const couponParamsSchema = z.object({
  id: objectIdSchema
}).strict();
