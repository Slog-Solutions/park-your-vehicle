import { AsyncLocalStorage } from 'node:async_hooks';
import pino from 'pino';
import pinoPretty from 'pino-pretty';
import { getActiveTraceContext } from '../config/opentelemetry.js';

// Default backend runtime timezone to IST (UTC+05:30) when unset
if (!process.env.TZ) {
  process.env.TZ = 'Asia/Kolkata';
}

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

/**
 * Formats a Date, epoch ms, or timestamp string as ISO-8601 in Indian Standard Time (+05:30).
 * Keeps the exact same instant as UTC while rendering Indian wall-clock date & time.
 */
export const formatIstIsoTimestamp = (input = Date.now()) => {
  let ms;
  if (input instanceof Date) {
    ms = input.getTime();
  } else if (typeof input === 'number') {
    ms = input;
  } else if (typeof input === 'string' && input.trim()) {
    ms = Date.parse(input);
  }
  const safeMs = Number.isFinite(ms) ? ms : Date.now();
  return new Date(safeMs + IST_OFFSET_MS).toISOString().replace('Z', '+05:30');
};

// Dedicated AsyncLocalStorage for request correlation (correlationId)
export const logContext = new AsyncLocalStorage();

const SENSITIVE_KEY_REGEX =
  /^(password|newPassword|currentPassword|confirmPassword|token|accessToken|refreshToken|idToken|firebaseToken|jwtToken|secret|jwtSecret|apiSecret|webhookSecret|apiKey|otp|secondOtp|authorization|cookie|set-cookie|bankDetails|accountNumber|upiId|privateKey)$/i;

export const sanitizeUrl = (url) => {
  if (!url || typeof url !== 'string' || !url.includes('?')) return url;
  return url.replace(
    /([?&](?:password|token|accessToken|refreshToken|secret|otp|apiKey|apiSecret|authorization)=)[^&#]*/gi,
    '$1[REDACTED]'
  );
};

const isHttpOrStreamObject = (val) => {
  if (!val || typeof val !== 'object') return false;
  const ctorName = val.constructor?.name;
  if (
    ctorName === 'IncomingMessage' ||
    ctorName === 'ServerResponse' ||
    ctorName === 'Socket' ||
    ctorName === 'TLSSocket'
  ) {
    return true;
  }
  return typeof val.pipe === 'function' || typeof val.setHeader === 'function' || typeof val.writeHead === 'function';
};

/**
 * Recursively sanitizes values before Pino serialization & redaction:
 * - Converts BSON ObjectId to string (prevents @pinojs/redact Buffer.parent TypeError)
 * - Masks Buffers / TypedArrays
 * - Converts Mongoose Documents to plain objects
 * - Redacts sensitive fields (passwords, tokens, secrets, OTPs, bankDetails) at any depth
 * - Guards against circular references and HTTP streams
 */
export const sanitizeLogValue = (val, seen = new WeakSet(), depth = 0) => {
  if (val === null || val === undefined || typeof val !== 'object') {
    return typeof val === 'function' ? undefined : val;
  }
  if (val instanceof Error) {
    return val;
  }
  if (val instanceof Date) {
    return formatIstIsoTimestamp(val);
  }
  if (val instanceof RegExp) {
    return val.toString();
  }
  if (Buffer.isBuffer(val) || ArrayBuffer.isView(val)) {
    return `[Buffer ${val.byteLength ?? val.length ?? 0}B]`;
  }
  if (val._bsontype === 'ObjectId' || typeof val.toHexString === 'function') {
    return val.toString();
  }
  if (isHttpOrStreamObject(val)) {
    return val;
  }
  if (seen.has(val) || depth > 8) {
    return '[Circular]';
  }
  seen.add(val);

  if (Array.isArray(val)) {
    return val.map((item) => sanitizeLogValue(item, seen, depth + 1));
  }

  let plainObj = val;
  if (typeof val.toObject === 'function') {
    try {
      plainObj = val.toObject({ getters: false, virtuals: false });
    } catch {
      plainObj = val;
    }
  }

  const out = {};
  for (const [key, value] of Object.entries(plainObj)) {
    if ((key === 'req' || key === 'res') && isHttpOrStreamObject(value)) {
      out[key] = value;
    } else if (SENSITIVE_KEY_REGEX.test(key)) {
      out[key] = '[REDACTED]';
    } else if (typeof value !== 'function') {
      out[key] = sanitizeLogValue(value, seen, depth + 1);
    }
  }
  return out;
};

/**
 * Creates a configured Pino instance.
 * - Development: Human-readable pretty logs via pino-pretty.
 * - Production: Pure structured JSON logs.
 * - Test: Synchronous structured logs.
 */
export const createPinoLogger = (env = process.env.NODE_ENV, customStream = undefined) => {
  const isProd = env === 'production';
  const isTest = env === 'test';
  const forceJson = process.env.PINO_LOG_JSON === 'true';
  const usePretty = !isProd && !isTest && !forceJson && !customStream;

  const level = process.env.LOG_LEVEL || (isProd ? 'info' : 'debug');

  const options = {
    level,
    timestamp: () => `,"time":"${formatIstIsoTimestamp()}"`,
    formatters: {
      level: (label) => ({ level: label.toUpperCase() }),
    },
    redact: {
      paths: ['req.headers.authorization', 'req.headers.cookie', 'res.headers["set-cookie"]'],
      censor: '[REDACTED]',
    },
    serializers: {
      err: (err) => sanitizeLogValue(pino.stdSerializers.err(err)),
    },
    hooks: {
      logMethod(inputArgs, method) {
        const sanitizedArgs = inputArgs.map((arg) => {
          if (arg && typeof arg === 'object' && !(arg instanceof Error)) {
            return sanitizeLogValue(arg);
          }
          return arg;
        });
        return method.apply(this, sanitizedArgs);
      },
    },
    mixin() {
      const contextFields = {};

      // Inject correlationId from AsyncLocalStorage
      const store = logContext.getStore();
      if (store?.correlationId) {
        contextFields.correlationId = store.correlationId;
      }

      // Inject OTel traceId + spanId when a recording span is active
      const otelCtx = getActiveTraceContext();
      if (otelCtx) {
        contextFields.traceId = otelCtx.traceId;
        contextFields.spanId = otelCtx.spanId;
      }

      return contextFields;
    },
  };

  if (customStream) {
    return pino(options, customStream);
  }

  if (usePretty) {
    const prettyStream = pinoPretty({
      colorize: true,
      translateTime: false,
      customPrettifiers: {
        time: (ts) => `[${formatIstIsoTimestamp(ts).replace('T', ' ')}]`,
      },
      ignore: 'pid,hostname',
      singleLine: false,
      errorLikeObjectKeys: ['err', 'error'],
    });
    return pino(options, prettyStream);
  }

  return pino(options);
};

export const pinoLogger = createPinoLogger();
export const pinoInstance = pinoLogger;

const invokeLog = (level, first, ...rest) => {
  // Respect production log level suppresses debug unless LOG_LEVEL explicitly enables debug/trace
  if (
    level === 'debug' &&
    process.env.NODE_ENV === 'production' &&
    process.env.LOG_LEVEL !== 'debug' &&
    process.env.LOG_LEVEL !== 'trace'
  ) {
    return;
  }

  if (rest.length === 0) {
    if (first instanceof Error) {
      pinoLogger[level]({ err: first }, first.message);
    } else {
      pinoLogger[level](first);
    }
    return;
  }

  if (first instanceof Error) {
    pinoLogger[level]({ err: first, details: rest.length === 1 ? rest[0] : rest }, first.message);
    return;
  }

  if (typeof first === 'object' && first !== null && !Array.isArray(first)) {
    const msg = typeof rest[0] === 'string' ? rest[0] : '';
    const remaining = typeof rest[0] === 'string' ? rest.slice(1) : rest;
    if (remaining.length > 0) {
      pinoLogger[level]({ ...first, details: remaining.length === 1 ? remaining[0] : remaining }, msg);
    } else {
      pinoLogger[level](first, msg);
    }
    return;
  }

  // First is a string or primitive, rest contains arguments
  const err = rest.find((item) => item instanceof Error);
  if (err) {
    const others = rest.filter((item) => item !== err);
    const meta = { err };
    if (others.length === 1) {
      if (typeof others[0] === 'object' && others[0] !== null && !Array.isArray(others[0])) {
        Object.assign(meta, others[0]);
      } else {
        meta.detail = others[0];
      }
    } else if (others.length > 1) {
      meta.details = others;
    }
    pinoLogger[level](meta, String(first));
    return;
  }

  if (rest.length === 1) {
    const arg = rest[0];
    if (
      typeof arg === 'object' &&
      arg !== null &&
      !Array.isArray(arg) &&
      arg._bsontype !== 'ObjectId' &&
      typeof arg.toHexString !== 'function' &&
      !(arg instanceof Date)
    ) {
      pinoLogger[level](arg, String(first));
    } else {
      pinoLogger[level]({ detail: arg }, String(first));
    }
    return;
  }

  pinoLogger[level]({ details: rest }, String(first));
};

export const logger = {
  pino: pinoLogger,
  info: (first, ...rest) => invokeLog('info', first, ...rest),
  warn: (first, ...rest) => invokeLog('warn', first, ...rest),
  error: (first, ...rest) => invokeLog('error', first, ...rest),
  debug: (first, ...rest) => invokeLog('debug', first, ...rest),
  fatal: (first, ...rest) => invokeLog('fatal', first, ...rest),
  trace: (first, ...rest) => invokeLog('trace', first, ...rest),
  child: (bindings) => pinoLogger.child(bindings),
};

export default logger;
