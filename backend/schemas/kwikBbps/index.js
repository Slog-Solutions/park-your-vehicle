import { z } from 'zod';
import { phoneSchema } from '../common/phone.js';

export const generateKwikQrSchema = z.object({
  orderId: z.string().min(1, { message: 'orderId is required' }),
  amountPaise: z.coerce.number().int().positive().optional(),
  amount: z.coerce.number().int().positive().optional(),
  customerMobile: phoneSchema.optional(),
  customerName: z.string().optional(),
  notes: z.record(z.any()).optional()
}).strict();

export const getKwikOrderSchema = z.object({
  orderId: z.string().min(1, { message: 'orderId parameter is required' })
}).strict();
