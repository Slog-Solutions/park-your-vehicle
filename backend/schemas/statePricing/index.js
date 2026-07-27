import { z } from 'zod';
import { objectIdSchema } from '../common/objectId.js';

const feeConfigSchema = z.object({
  amount: z.coerce.number().nonnegative(),
  discountType: z.enum(['flat', 'percentage']),
  discountValue: z.coerce.number().nonnegative().default(0)
}).strict();

export const upsertStatePricingSchema = z.object({
  state: z.string().min(1, { message: 'State is required' }),
  convenienceFee: feeConfigSchema,
  handlingFee: feeConfigSchema,
  lateFee: feeConfigSchema,
  gstPercent: z.coerce.number().min(0).max(100).optional()
}).strict();

export const statePricingParamsSchema = z.object({
  state: z.string().min(1, { message: 'State is required' })
}).strict();

export const deleteStatePricingParamsSchema = z.object({
  id: objectIdSchema
}).strict();
