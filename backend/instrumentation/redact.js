// backend/instrumentation/redact.js
//
// Deep-redacts sensitive field values before anything touches a log line or
// the in-memory debug collector. The real query still runs against MongoDB
// with the real values — this only scrubs what we CAPTURE for observability.

const SENSITIVE_KEY_PATTERN = new RegExp(
  [
    'password', 'passwd', 'pwd',
    'token', 'jwt', 'refreshtoken', 'accesstoken', 'idtoken',
    'secret', 'apikey', 'api_key', 'privatekey', 'private_key',
    'otp', 'otpcode', 'pin',
    'card', 'cvv', 'cvc', 'cardnumber', 'expiry',
    'ssn', 'aadhaar', 'aadhar', 'pan',
    'authorization', 'auth',
    'razorpay_signature', 'razorpaysignature', 'webhooksecret',
  ].join('|'),
  'i'
);

const REDACTED = '[REDACTED]';
const MAX_DEPTH = 6;

export function redactDeep(value, depth = 0) {
  if (value == null || depth > MAX_DEPTH) return value;

  if (Array.isArray(value)) {
    return value.map((v) => redactDeep(v, depth + 1));
  }

  // Buffers/ObjectIds/Dates etc. — leave primitives and non-plain objects alone,
  // only walk plain objects recursively.
  if (value && typeof value === 'object' && value.constructor === Object) {
    const out = {};
    for (const key of Object.keys(value)) {
      if (SENSITIVE_KEY_PATTERN.test(key)) {
        out[key] = REDACTED;
      } else {
        out[key] = redactDeep(value[key], depth + 1);
      }
    }
    return out;
  }

  return value;
}

// Shape signature = collection + op + sorted field names only (never values).
// Used for N+1 / repeated-query detection so we never need real values at all.
export function shapeSignature(collection, op, filterLike) {
  let keys = [];
  try {
    if (filterLike && typeof filterLike === 'object') {
      keys = Object.keys(filterLike).sort();
    }
  } catch {
    // ignore
  }
  return `${collection}.${op}(${keys.join(',')})`;
}
