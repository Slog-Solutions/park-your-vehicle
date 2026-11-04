import crypto from 'crypto';

/**
 * Generate a cryptographically secure numeric OTP of specified length.
 * Default length: 6 digits (range: 100000 - 999999)
 */
export const generateSecureOtp = (digits = 6) => {
  const min = Math.pow(10, digits - 1);
  const max = Math.pow(10, digits);
  return crypto.randomInt(min, max).toString();
};

/**
 * Constant-time comparison between two strings to prevent timing attacks.
 */
export const timingSafeMatch = (a, b) => {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const strA = a.trim();
  const strB = b.trim();
  if (!strA || !strB) return false;

  const bufA = Buffer.from(strA, 'utf8');
  const bufB = Buffer.from(strB, 'utf8');

  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
};

/**
 * Escape regular expression special characters to prevent ReDoS and regex injection.
 */
export const escapeRegex = (str = '') => {
  if (typeof str !== 'string') return '';
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
};

/**
 * Validates file buffer magic bytes to ensure the uploaded file is a legitimate image.
 * Supports JPEG, PNG, GIF, WebP.
 */
export const validateImageMagicBytes = (buffer) => {
  if (!buffer || !Buffer.isBuffer(buffer) || buffer.length < 4) return false;

  // JPEG: FF D8 FF
  if (buffer[0] === 0xFF && buffer[1] === 0xD8 && buffer[2] === 0xFF) {
    return true;
  }
  // PNG: 89 50 4E 47
  if (buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4E && buffer[3] === 0x47) {
    return true;
  }
  // GIF: 47 49 46 38 ('GIF8')
  if (buffer[0] === 0x47 && buffer[1] === 0x49 && buffer[2] === 0x46 && buffer[3] === 0x38) {
    return true;
  }
  // WebP: RIFF ... WEBP
  if (
    buffer.length >= 12 &&
    buffer[0] === 0x52 && buffer[1] === 0x49 && buffer[2] === 0x46 && buffer[3] === 0x46 &&
    buffer[8] === 0x57 && buffer[9] === 0x45 && buffer[10] === 0x42 && buffer[11] === 0x50
  ) {
    return true;
  }
  return false;
};

/**
 * Server-side HTML sanitizer for user-provided rich text content.
 * Strips executable scripts, event handlers (onclick, onload, etc.), and unsafe URIs.
 */
export const sanitizeHtml = (dirty = '') => {
  if (typeof dirty !== 'string') return '';

  return dirty
    // Remove script tags and their content
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
    // Remove style tags and their content
    .replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, '')
    // Remove iframe, object, embed, applet, meta, link, base
    .replace(/<\/?(iframe|object|embed|applet|meta|link|base|form|input|button)\b[^>]*>/gi, '')
    // Remove all on* event handlers (e.g. onclick, onerror, onload)
    .replace(/\s+on[a-z]+\s*=\s*(['"][^'"]*['"]|[^\s>]+)/gi, '')
    // Remove javascript: and vbscript: URIs
    .replace(/href\s*=\s*(['"])\s*(?:javascript|vbscript|data):.*?\1/gi, 'href="#"')
    .replace(/src\s*=\s*(['"])\s*(?:javascript|vbscript):.*?\1/gi, 'src=""')
    .trim();
};
