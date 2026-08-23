import { z } from 'zod';
import { objectIdSchema } from '../common/objectId.js';
import { positiveAmountSchema } from '../common/amount.js';

export const getSellerPayoutDetailsSchema = z.object({
  sellerId: objectIdSchema
}).strict();

export const recordSellerPayoutSchema = z.object({
  sellerId: objectIdSchema,
  amount: positiveAmountSchema,
  weekStart: z.string().min(1, { message: 'weekStart is required' }),
  weekEnd: z.string().min(1, { message: 'weekEnd is required' }),
  paymentMethod: z.string().optional(),
  referenceId: z.string().optional(),
  note: z.string().optional(),
  parkingSpaceIds: z.array(objectIdSchema).optional()
}).strict();

export const previewWeeklyPayoutsSchema = z.object({
  weekStart: z.string().min(1, { message: 'weekStart query parameter is required' }),
  weekEnd: z.string().min(1, { message: 'weekEnd query parameter is required' }),
  commissionPercent: z.coerce.number().min(0).max(100).optional()
});

export const recordWeeklyPayoutsSchema = z.object({
  weekStart: z.string().min(1, { message: 'weekStart is required' }),
  weekEnd: z.string().min(1, { message: 'weekEnd is required' }),
  commissionPercent: z.coerce.number().min(0).max(100).optional(),
  paymentMethod: z.string().optional(),
  referenceId: z.string().optional(),
  note: z.string().optional()
}).strict();
