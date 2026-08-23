import { z } from 'zod';
import { objectIdSchema } from '../common/objectId.js';
import { positiveAmountSchema } from '../common/amount.js';

export const webhookBodySchema = z.object({
  event: z.string(),
  payload: z.record(z.any())
});

export const createQrSchema = z.object({
  bookingId: objectIdSchema,
  endTime: z.string().optional()
}).strict();

export const initiatePaymentSchema = z.object({
  bookingId: objectIdSchema,
  amount: positiveAmountSchema,
  isPaise: z.coerce.boolean().optional(),
  extend: z.coerce.boolean().optional(),
  fine: z.coerce.boolean().optional()
}).strict();

export const verifyPaymentSchema = z.object({
  razorpayPaymentId: z.string().optional(),
  razorpayOrderId: z.string().optional(),
  razorpaySignature: z.string().optional(),
  razorpay_payment_id: z.string().optional(),
  razorpay_order_id: z.string().optional(),
  razorpay_signature: z.string().optional(),
  bookingId: objectIdSchema,
  extend: z.coerce.boolean().optional(),
  fine: z.coerce.boolean().optional(),
  refundExpired: z.coerce.boolean().optional(),
  endTime: z.string().optional(),
  couponId: z.string().optional(),
  discount: z.coerce.number().optional(),
  vehicleNumber: z.string().optional()
}).refine(data => {
  const hasCamel = data.razorpayPaymentId && data.razorpayOrderId && data.razorpaySignature;
  const hasSnake = data.razorpay_payment_id && data.razorpay_order_id && data.razorpay_signature;
  return hasCamel || hasSnake;
}, {
  message: "Razorpay signature verification details (payment_id, order_id, signature) are required"
});

export const cashPaymentParamsSchema = z.object({
  bookingId: objectIdSchema
}).strict();

export const cashPaymentBodySchema = z.object({
  receivedCashAmount: positiveAmountSchema.optional(),
  endTime: z.string().optional()
}).strict();

export const paymentDetailsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(10),
  status: z.string().optional(),
  method: z.string().optional(),
  startDate: z.string().optional(),
  endDate: z.string().optional(),
  type: z.string().optional(),
  includeStats: z.string().optional(),
  includeAnalytics: z.string().optional()
});

export const createBuyerQrSchema = z.object({
  bookingId: objectIdSchema,
  totalAmout: positiveAmountSchema.optional()
}).strict();

export const createFineQrSchema = z.object({
  bookingId: objectIdSchema,
  fineAmount: positiveAmountSchema.optional()
}).strict();

export const chargeFeeSchema = z.object({
  bookingId: objectIdSchema,
  parkingSpaceId: objectIdSchema.optional(),
  endTime: z.string().optional()
}).strict();

export const adminPaymentsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(10),
  status: z.string().optional(),
  method: z.string().optional(),
  userId: objectIdSchema.optional(),
  captainId: objectIdSchema.optional(),
  vehicleNumber: z.string().optional(),
  startDate: z.string().optional(),
  endDate: z.string().optional(),
  type: z.string().optional()
});

export const adminCaptainsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(10),
  search: z.string().optional()
});

export const invoiceParamsSchema = z.object({
  bookingId: objectIdSchema
}).strict();
