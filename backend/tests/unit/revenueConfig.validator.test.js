// backend/tests/unit/revenueConfig.validator.test.js
// Unit tests for Zod revenue config validation schema
import { describe, it, expect } from 'vitest';
import { RevenueConfigInputSchema } from '../../validators/revenueConfig.validator.js';

// ─── Valid inputs ─────────────────────────────────────────────────────────────

describe('RevenueConfigInputSchema - valid inputs', () => {
  it('should accept a minimal valid config with just scope', () => {
    const result = RevenueConfigInputSchema.safeParse({ scope: 'global' });
    expect(result.success).toBe(true);
  });

  it('should accept a full valid global config', () => {
    const result = RevenueConfigInputSchema.safeParse({
      scope: 'global',
      commissionRule: { type: 'percentage', value: 15, minAmount: 0 },
      convenienceFeeRule: { type: 'fixed', value: 10, isCustomerPaid: true },
      gstRule: { percent: 18, appliesTo: { platformFees: true } },
      isActive: true,
      description: 'Global config',
    });
    expect(result.success).toBe(true);
  });

  it('should accept all valid scope values', () => {
    const scopes = ['global', 'vendor_type', 'vendor', 'vendor_override', 'parking_space', 'parking_override'];
    for (const scope of scopes) {
      const result = RevenueConfigInputSchema.safeParse({ scope });
      expect(result.success).toBe(true);
    }
  });

  it('should accept all valid vendorType values', () => {
    const types = ['government', 'private', 'home'];
    for (const vendorType of types) {
      const result = RevenueConfigInputSchema.safeParse({ scope: 'vendor_type', vendorType });
      expect(result.success).toBe(true);
    }
  });

  it('should accept cancellationRules with tiers', () => {
    const result = RevenueConfigInputSchema.safeParse({
      scope: 'global',
      cancellationRules: {
        enabled: true,
        tiers: [
          { hoursBeforeStart: 24, refundPercent: 100 },
          { hoursBeforeStart: 6, refundPercent: 50, platformRetainFee: 25 },
        ],
        noShowRefundPercent: 0,
      },
    });
    expect(result.success).toBe(true);
  });

  it('should accept withdrawalRule with valid settlementCycle', () => {
    const cycles = ['instant', 'daily', 'weekly', 'monthly', 'on_demand'];
    for (const cycle of cycles) {
      const result = RevenueConfigInputSchema.safeParse({
        scope: 'vendor',
        withdrawalRule: { settlementCycle: cycle, holdPeriodHours: 24 },
      });
      expect(result.success).toBe(true);
    }
  });
});

// ─── Invalid inputs ───────────────────────────────────────────────────────────

describe('RevenueConfigInputSchema - invalid inputs', () => {
  it('should reject an invalid scope value', () => {
    const result = RevenueConfigInputSchema.safeParse({ scope: 'invalid_scope' });
    expect(result.success).toBe(false);
  });

  it('should reject missing scope', () => {
    const result = RevenueConfigInputSchema.safeParse({ isActive: true });
    expect(result.success).toBe(false);
  });

  it('should reject negative commission value', () => {
    const result = RevenueConfigInputSchema.safeParse({
      scope: 'global',
      commissionRule: { type: 'percentage', value: -5 },
    });
    expect(result.success).toBe(false);
  });

  it('should reject GST percentage above 100', () => {
    const result = RevenueConfigInputSchema.safeParse({
      scope: 'global',
      gstRule: { percent: 150 },
    });
    expect(result.success).toBe(false);
  });

  it('should reject refundPercent outside 0-100 in cancellation tiers', () => {
    const result = RevenueConfigInputSchema.safeParse({
      scope: 'global',
      cancellationRules: {
        tiers: [{ hoursBeforeStart: 24, refundPercent: 110 }],
      },
    });
    expect(result.success).toBe(false);
  });

  it('should reject invalid vendorType', () => {
    const result = RevenueConfigInputSchema.safeParse({
      scope: 'vendor_type',
      vendorType: 'corporate', // not in enum
    });
    expect(result.success).toBe(false);
  });

  it('should reject invalid commissionRule type', () => {
    const result = RevenueConfigInputSchema.safeParse({
      scope: 'global',
      commissionRule: { type: 'unknown_type', value: 10 },
    });
    expect(result.success).toBe(false);
  });
});

