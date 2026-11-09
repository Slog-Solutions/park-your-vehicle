// frontend/src/tests/schemas.test.ts
import { describe, it, expect } from 'vitest';
import { loginSchema, registerSchema } from '../schemas/auth.schema';
import { bookingSchema } from '../schemas/booking.schema';

describe('Frontend Auth Schemas', () => {
  describe('loginSchema', () => {
    it('validates correct email and password', () => {
      const valid = { email: 'user@example.com', password: 'SecretPassword123' };
      const result = loginSchema.safeParse(valid);
      expect(result.success).toBe(true);
    });

    it('rejects invalid email', () => {
      const invalid = { email: 'not-an-email', password: 'SecretPassword123' };
      const result = loginSchema.safeParse(invalid);
      expect(result.success).toBe(false);
    });

    it('rejects empty password', () => {
      const invalid = { email: 'user@example.com', password: '' };
      const result = loginSchema.safeParse(invalid);
      expect(result.success).toBe(false);
    });
  });

  describe('registerSchema', () => {
    it('validates matching passwords', () => {
      const valid = {
        name: 'John Doe',
        email: 'john@example.com',
        password: 'Password123!',
        confirmPassword: 'Password123!',
      };
      const result = registerSchema.safeParse(valid);
      expect(result.success).toBe(true);
    });

    it('rejects mismatched passwords', () => {
      const invalid = {
        name: 'John Doe',
        email: 'john@example.com',
        password: 'Password123!',
        confirmPassword: 'DifferentPassword!',
      };
      const result = registerSchema.safeParse(invalid);
      expect(result.success).toBe(false);
      if (!result.success) {
        const paths = result.error.issues.map((i) => i.path[0]);
        expect(paths).toContain('confirmPassword');
      }
    });
  });
});

describe('Frontend Booking Schema', () => {
  it('validates exit time after entry time', () => {
    const valid = {
      bookingDate: '2026-11-10',
      entryTime: '10:00',
      exitTime: '12:00',
    };
    const result = bookingSchema.safeParse(valid);
    expect(result.success).toBe(true);
  });

  it('rejects exit time earlier than or equal to entry time', () => {
    const invalid = {
      bookingDate: '2026-11-10',
      entryTime: '14:00',
      exitTime: '12:00',
    };
    const result = bookingSchema.safeParse(invalid);
    expect(result.success).toBe(false);
  });
});

