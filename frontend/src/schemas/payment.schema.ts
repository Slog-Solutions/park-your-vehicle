import { z } from 'zod';
import { requiredString, positiveNumber } from '@/schemas/common.schema';

export const paymentSchema = z.object({
  amount: positiveNumber("Amount must be a positive number"),
  couponCode: z.string().trim().optional(),
  paymentMethod: requiredString("Payment method is required"),
  transactionId: z.string().trim().optional(),
});

export type PaymentInput = z.infer<typeof paymentSchema>;
