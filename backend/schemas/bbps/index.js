import { z } from 'zod';
import { phoneSchema } from '../common/phone.js';
import { positiveAmountSchema } from '../common/amount.js';

export const billersParamsSchema = z.object({
  service: z.string().min(1, { message: 'Service parameter is required' })
}).strict();

export const billerDetailParamsSchema = z.object({
  opid: z.string().min(1, { message: 'Biller ID parameter is required' })
}).strict();

export const billFetchBodySchema = z.object({
  billerId: z.string().min(1, { message: 'Biller ID is required' }),
  customerParams: z.record(z.any())
}).strict();

export const initiateBbpsPaymentBodySchema = z.object({
  billerId: z.string().min(1, { message: 'Biller ID is required' }),
  amount: positiveAmountSchema,
  customerParams: z.record(z.any()),
  customerMobile: phoneSchema
}).strict();

export const verifyBbpsPaymentBodySchema = z.object({
  razorpayPaymentId: z.string().min(1, { message: 'razorpayPaymentId is required' }),
  razorpayOrderId: z.string().min(1, { message: 'razorpayOrderId is required' }),
  razorpaySignature: z.string().min(1, { message: 'razorpaySignature is required' })
}).strict();

export const createBbpsQrBodySchema = z.object({
  billerId: z.string().min(1, { message: 'Biller ID is required' }),
  amount: positiveAmountSchema,
  customerParams: z.record(z.any()),
  customerMobile: phoneSchema
}).strict();

export const getTransactionStatusParamsSchema = z.object({
  order_id: z.string().min(1, { message: 'order_id is required' })
}).strict();
