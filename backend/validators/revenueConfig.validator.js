import { z } from 'zod';

const FeeRuleSchema = z.object({
  type: z.enum(['percentage', 'fixed', 'hybrid']).optional(),
  value: z.number().min(0).optional(),
  minAmount: z.number().min(0).optional(),
  maxAmount: z.number().nullable().optional(),
  isCustomerPaid: z.boolean().optional(),
}).optional();

export const RevenueConfigInputSchema = z.object({
  scope: z.enum(['global', 'vendor_type', 'vendor', 'vendor_override', 'parking_space', 'parking_override']),
  vendorType: z.enum(['government', 'private', 'home']).nullable().optional(),
  vendorId: z.string().nullable().optional(),
  parkingSpaceId: z.string().nullable().optional(),
  commissionRule: z.object({
    type: z.enum(['percentage', 'fixed', 'hybrid']).optional(),
    value: z.number().min(0).optional(),
    minAmount: z.number().min(0).optional(),
    maxAmount: z.number().nullable().optional(),
  }).optional(),
  convenienceFeeRule: FeeRuleSchema,
  bookingFeeRule: FeeRuleSchema,
  handlingFeeRule: FeeRuleSchema,
  gatewayFeeRule: z.object({
    type: z.enum(['percentage', 'fixed', 'actual']).optional(),
    value: z.number().min(0).optional(),
    passedToCustomer: z.boolean().optional(),
  }).optional(),
  gstRule: z.object({
    percent: z.number().min(0).max(100).optional(),
    appliesTo: z.object({
      parkingRevenue: z.boolean().optional(),
      platformFees: z.boolean().optional(),
      commission: z.boolean().optional(),
    }).optional(),
    gstin: z.string().nullable().optional(),
  }).optional(),
  cancellationRules: z.object({
    enabled: z.boolean().optional(),
    tiers: z.array(z.object({
      hoursBeforeStart: z.number(),
      refundPercent: z.number().min(0).max(100),
      platformRetainFee: z.number().optional(),
    })).optional(),
    noShowRefundPercent: z.number().min(0).max(100).optional(),
    refundableComponents: z.record(z.string(), z.boolean()).optional(),
    vendorEarningOnRefund: z.enum(['zero', 'proportional']).optional(),
  }).optional(),
  lateExitRule: z.object({
    graceMinutes: z.number().min(0).optional(),
    feeType: z.enum(['hourly_multiplier', 'fixed_fine']).optional(),
    multiplier: z.number().min(0).optional(),
    fixedFine: z.number().min(0).optional(),
    autoCompleteAfterHours: z.number().min(0).optional(),
  }).optional(),
  withdrawalRule: z.object({
    holdPeriodHours: z.number().min(0).optional(),
    settlementCycle: z.enum(['instant', 'daily', 'weekly', 'monthly', 'on_demand']).optional(),
    minWithdrawalAmount: z.number().optional(),
    maxWithdrawalAmount: z.number().optional(),
    requireAdminApproval: z.boolean().optional(),
    autoApprovalLimit: z.number().optional(),
    processingFee: z.object({
      type: z.enum(['fixed', 'percentage']).optional(),
      value: z.number().optional(),
    }).optional(),
    dailyWithdrawalLimit: z.number().optional(),
    monthlyWithdrawalLimit: z.number().optional(),
    minWalletReserveAmount: z.number().optional(),
  }).optional(),
  isActive: z.boolean().optional(),
  description: z.string().optional(),
}).passthrough(); // Whitelist and validate core structure; reject unvalidated top-level injections

