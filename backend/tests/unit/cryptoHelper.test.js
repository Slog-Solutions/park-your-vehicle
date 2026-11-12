// backend/tests/unit/cryptoHelper.test.js
// Unit tests for utility functions in utils/cryptoHelper.js
import { describe, it, expect } from 'vitest';
import {
  generateSecureOtp,
  timingSafeMatch,
  escapeRegex,
  validateImageMagicBytes,
  sanitizeHtml,
} from '../../utils/cryptoHelper.js';

// ─── generateSecureOtp ───────────────────────────────────────────────────────

describe('generateSecureOtp', () => {
  it('should return a 6-digit string by default', () => {
    const otp = generateSecureOtp();
    expect(typeof otp).toBe('string');
    expect(otp).toMatch(/^\d{6}$/);
  });

  it('should return a 4-digit OTP when digits=4', () => {
    const otp = generateSecureOtp(4);
    expect(otp).toMatch(/^\d{4}$/);
  });

  it('should return a numeric value in the valid range', () => {
    for (let i = 0; i < 20; i++) {
      const otp = generateSecureOtp(6);
      const num = parseInt(otp, 10);
      expect(num).toBeGreaterThanOrEqual(100000);
      expect(num).toBeLessThan(1000000);
    }
  });

  it('should generate unique OTPs (statistically)', () => {
    const otps = new Set(Array.from({ length: 50 }, () => generateSecureOtp()));
    // With 1 million possibilities and 50 samples, collision is astronomically unlikely
    expect(otps.size).toBeGreaterThan(45);
  });
});

// ─── timingSafeMatch ─────────────────────────────────────────────────────────

describe('timingSafeMatch', () => {
  it('should return true for identical strings', () => {
    expect(timingSafeMatch('abc123', 'abc123')).toBe(true);
  });

  it('should return false for different strings of same length', () => {
    expect(timingSafeMatch('abc123', 'xyz456')).toBe(false);
  });

  it('should return false for different length strings', () => {
    expect(timingSafeMatch('abc', 'abcd')).toBe(false);
  });

  it('should return false if either argument is not a string', () => {
    expect(timingSafeMatch(null, 'abc')).toBe(false);
    expect(timingSafeMatch('abc', undefined)).toBe(false);
    expect(timingSafeMatch(123, 'abc')).toBe(false);
  });

  it('should return false for empty strings', () => {
    expect(timingSafeMatch('', '')).toBe(false);
    expect(timingSafeMatch('abc', '')).toBe(false);
  });

  it('should handle HMAC-hex strings correctly', () => {
    const sig = 'a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2';
    expect(timingSafeMatch(sig, sig)).toBe(true);
    expect(timingSafeMatch(sig, sig.replace('a', 'b'))).toBe(false);
  });
});

// ─── escapeRegex ─────────────────────────────────────────────────────────────

describe('escapeRegex', () => {
  it('should escape all special regex characters', () => {
    const input = '.*+?^${}()|[]\\';
    const escaped = escapeRegex(input);
    // Every special char should now be escaped — safe to use in RegExp
    expect(() => new RegExp(escaped)).not.toThrow();
  });

  it('should leave plain alphanumeric strings unchanged', () => {
    expect(escapeRegex('hello123')).toBe('hello123');
  });

  it('should handle empty string', () => {
    expect(escapeRegex('')).toBe('');
  });

  it('should return empty string for non-string input', () => {
    expect(escapeRegex(null)).toBe('');
    expect(escapeRegex(undefined)).toBe('');
    expect(escapeRegex(42)).toBe('');
  });

  it('should escape user search terms to prevent ReDoS', () => {
    const userInput = 'park(one|two).*';
    const escaped = escapeRegex(userInput);
    const regex = new RegExp(escaped, 'i');
    // Should match the literal string, not treat it as a regex
    expect(regex.test('park(one|two).*')).toBe(true);
    expect(regex.test('parkone')).toBe(false);
  });
});

// ─── validateImageMagicBytes ─────────────────────────────────────────────────

describe('validateImageMagicBytes', () => {
  it('should return true for JPEG magic bytes (FF D8 FF)', () => {
    const jpegBuffer = Buffer.from([0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x10]);
    expect(validateImageMagicBytes(jpegBuffer)).toBe(true);
  });

  it('should return true for PNG magic bytes (89 50 4E 47)', () => {
    const pngBuffer = Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A]);
    expect(validateImageMagicBytes(pngBuffer)).toBe(true);
  });

  it('should return true for GIF magic bytes (GIF8)', () => {
    const gifBuffer = Buffer.from([0x47, 0x49, 0x46, 0x38, 0x39, 0x61]);
    expect(validateImageMagicBytes(gifBuffer)).toBe(true);
  });

  it('should return true for WebP magic bytes', () => {
    const webpBuffer = Buffer.alloc(16);
    webpBuffer.write('RIFF', 0);
    webpBuffer.write('WEBP', 8);
    expect(validateImageMagicBytes(webpBuffer)).toBe(true);
  });

  it('should return false for a non-image buffer', () => {
    const textBuffer = Buffer.from('Hello, World!');
    expect(validateImageMagicBytes(textBuffer)).toBe(false);
  });

  it('should return false for null/undefined', () => {
    expect(validateImageMagicBytes(null)).toBe(false);
    expect(validateImageMagicBytes(undefined)).toBe(false);
  });

  it('should return false for a buffer that is too short', () => {
    expect(validateImageMagicBytes(Buffer.from([0xFF, 0xD8]))).toBe(false);
  });
});

// ─── sanitizeHtml ─────────────────────────────────────────────────────────────

describe('sanitizeHtml', () => {
  it('should strip <script> tags and their content', () => {
    const input = '<p>Hello</p><script>alert("xss")</script>';
    const output = sanitizeHtml(input);
    expect(output).not.toContain('<script>');
    expect(output).not.toContain('alert');
    expect(output).toContain('<p>Hello</p>');
  });

  it('should strip on* event handlers', () => {
    const input = '<img src="x" onerror="alert(1)">';
    const output = sanitizeHtml(input);
    expect(output).not.toContain('onerror');
  });

  it('should strip javascript: href URIs', () => {
    const input = '<a href="javascript:alert(1)">click</a>';
    const output = sanitizeHtml(input);
    expect(output).not.toContain('javascript:');
  });

  it('should strip <iframe> tags', () => {
    const input = '<iframe src="https://evil.com"></iframe>';
    const output = sanitizeHtml(input);
    expect(output).not.toContain('iframe');
  });

  it('should strip <style> tags', () => {
    const input = '<style>body { display: none; }</style><p>Content</p>';
    const output = sanitizeHtml(input);
    expect(output).not.toContain('<style>');
    expect(output).toContain('<p>Content</p>');
  });

  it('should return empty string for non-string input', () => {
    expect(sanitizeHtml(null)).toBe('');
    expect(sanitizeHtml(undefined)).toBe('');
    expect(sanitizeHtml(42)).toBe('');
  });

  it('should leave safe HTML intact', () => {
    const input = '<p><strong>Bold</strong> and <em>italic</em></p>';
    const output = sanitizeHtml(input);
    expect(output).toContain('<strong>Bold</strong>');
    expect(output).toContain('<em>italic</em>');
  });
});

