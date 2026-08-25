import { z } from 'zod';
import { phoneSchema } from '../common/phone.js';
import { positiveAmountSchema } from '../common/amount.js';

export const detectOperatorBodySchema = z.object({
  mobile: phoneSchema
}).strict();

export const mobilePlansQuerySchema = z.object({
  opid: z.string().min(1, { message: 'opid query parameter is required' }),
  circle_code: z.string().min(1, { message: 'circle_code query parameter is required' })
});

export const initiateMobileRechargeBodySchema = z.object({
  mobile: phoneSchema,
  opid: z.union([z.string(), z.number()]),
  circle_code: z.union([z.string(), z.number()]),
  amount: positiveAmountSchema,
  plan_type: z.string().optional(),
  plan_desc: z.string().optional(),
  plan_validity: z.string().optional()
}).strict();

export const verifyMobileRechargeBodySchema = z.object({
  razorpay_order_id: z.string().min(1, { message: 'razorpay_order_id is required' }),
  razorpay_payment_id: z.string().min(1, { message: 'razorpay_payment_id is required' }),
  razorpay_signature: z.string().min(1, { message: 'razorpay_signature is required' }),
  order_id: z.string().min(1, { message: 'order_id is required' })
}).strict();

export const dthPlansParamsSchema = z.object({
  opid: z.string().min(1, { message: 'opid is required' })
}).strict();

export const initiateDthRechargeBodySchema = z.object({
  subscriber_id: z.string().min(1, { message: 'subscriber_id is required' }),
  opid: z.union([z.string(), z.number()]),
  amount: positiveAmountSchema,
  plan_type: z.string().optional(),
  plan_desc: z.string().optional(),
  plan_validity: z.string().optional()
}).strict();

export const verifyDthRechargeBodySchema = z.object({
  razorpay_order_id: z.string().min(1, { message: 'razorpay_order_id is required' }),
  razorpay_payment_id: z.string().min(1, { message: 'razorpay_payment_id is required' }),
  razorpay_signature: z.string().min(1, { message: 'razorpay_signature is required' }),
  order_id: z.string().min(1, { message: 'order_id is required' })
}).strict();

export const getRechargeTransactionStatusParamsSchema = z.object({
  order_id: z.string().min(1, { message: 'order_id is required' })
}).strict();
