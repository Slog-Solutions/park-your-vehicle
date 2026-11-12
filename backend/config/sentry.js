// backend/config/sentry.js
// -------------------------------------------------
// Sentry error monitoring initialisation & helpers.
// Integrates correlationId (AsyncLocalStorage) and OpenTelemetry trace context
// into Sentry events with strict PII/secret sanitization.
// -------------------------------------------------

import * as Sentry from '@sentry/node';
import { logger, logContext, sanitizeLogValue, sanitizeUrl, formatIstIsoTimestamp } from '../utils/logger.js';
import { getActiveTraceContext } from './opentelemetry.js';

if (!process.env.TZ) {
  process.env.TZ = 'Asia/Kolkata';
}

const toEpochMs = (ts) =>
  typeof ts === 'number' && Number.isFinite(ts) ? (ts < 1e11 ? ts * 1000 : ts) : Date.now();

let _initialised = false;

/**
 * Initialise Sentry SDK.
 * - Skipped (with structured warning log) when SENTRY_DSN is not configured.
 * - Safe to call multiple times; only the first call takes effect.
 */
export const initSentry = () => {
  if (_initialised) return;

  const dsn = process.env.SENTRY_DSN;

  if (!dsn) {
    logger.warn(
      { telemetry: 'sentry', enabled: false },
      '[Sentry] SENTRY_DSN not set — remote Sentry reporting disabled'
    );
    _initialised = true;
    return;
  }

  const env = process.env.NODE_ENV || 'development';
  const integrations = [];
  if (typeof Sentry.openTelemetryIntegration === 'function') {
    integrations.push(Sentry.openTelemetryIntegration());
  }
  if (typeof Sentry.pinoIntegration === 'function') {
    integrations.push(
      Sentry.pinoIntegration({
        log: { levels: ['info', 'warn', 'error', 'fatal'] },
        // Errors/exceptions are captured by Express errorHandler and captureSentryException
        // with full request context — avoid duplicate Issues from logger.error calls.
        error: { levels: [] },
      })
    );
  }
  if (typeof Sentry.nodeRuntimeMetricsIntegration === 'function') {
    const parsedInterval = Number(process.env.SENTRY_RUNTIME_METRICS_INTERVAL_MS);
    const runtimeOpts =
      Number.isFinite(parsedInterval) && parsedInterval >= 1000
        ? { collectionIntervalMs: parsedInterval }
        : undefined;
    integrations.push(Sentry.nodeRuntimeMetricsIntegration(runtimeOpts));
  }

  const SENSITIVE_ATTR_RE =
    /(password|passcode|secret|token|authorization|cookie|cvv|api[_-]?key|private[_-]?key)|(?:^|[_.-])(otp|pin|jwt)(?:$|[_.-])/i;
  const scrubAttributes = (obj, depth = 0, seen = new WeakSet()) => {
    if (!obj || typeof obj !== 'object' || depth > 4 || seen.has(obj)) return obj;
    seen.add(obj);
    if (Array.isArray(obj)) {
      return obj.map((item) => scrubAttributes(item, depth + 1, seen));
    }
    const clean = {};
    for (const [k, v] of Object.entries(obj)) {
      const normalized = k.replace(/([a-z0-9])([A-Z])/g, '$1_$2');
      if (SENSITIVE_ATTR_RE.test(normalized)) {
        clean[k] = '[Filtered]';
      } else if (v && typeof v === 'object') {
        clean[k] = scrubAttributes(v, depth + 1, seen);
      } else {
        clean[k] = v;
      }
    }
    return clean;
  };

  Sentry.init({
    dsn,
    environment: env,
    release: process.env.SENTRY_RELEASE || process.env.npm_package_version,
    enableLogs: true,
    // OpenTelemetry NodeSDK owns tracing & sampling (exports spans via Sentry OTLP).
    // Disabling Sentry's competing OTel setup avoids duplicate spans & mismatched trace IDs.
    enableOpenTelemetrySetup: false,
    ...(integrations.length > 0 ? { integrations } : {}),

    beforeSendLog(log) {
      if (!log) return log;
      if (log.attributes?.otelSpan || log.attributes?.otelMetrics) {
        return null;
      }
      if (
        typeof log.message === 'string' &&
        (log.message.startsWith('[OTel Span]') || log.message.startsWith('[OTel Metrics]'))
      ) {
        return null;
      }
      const istTime = formatIstIsoTimestamp(toEpochMs(log.timestamp));
      const sanitizedAttrs =
        log.attributes && typeof log.attributes === 'object' ? scrubAttributes(log.attributes) : {};
      return {
        ...log,
        attributes: {
          ...sanitizedAttrs,
          timestamp_ist: istTime,
          timezone: 'Asia/Kolkata (+05:30)',
        },
      };
    },

    beforeSend(event) {
      // Correlate Sentry events with active correlationId & OpenTelemetry trace/span IDs
      const correlationId = logContext.getStore()?.correlationId;
      const otelCtx = getActiveTraceContext();

      event.tags = event.tags || {};
      event.tags.timezone = event.tags.timezone || 'Asia/Kolkata';
      event.contexts = {
        ...event.contexts,
        timezone: {
          name: 'Asia/Kolkata',
          offset: '+05:30',
          timestamp_ist: formatIstIsoTimestamp(toEpochMs(event.timestamp)),
        },
      };
      if (correlationId && !event.tags['correlation.id']) {
        event.tags['correlation.id'] = correlationId;
      }
      if (otelCtx) {
        if (!event.tags['trace.id']) event.tags['trace.id'] = otelCtx.traceId;
        if (!event.tags['span.id']) event.tags['span.id'] = otelCtx.spanId;
      }

      // Strip sensitive request bodies, cookies, tokens & headers before sending
      if (event.request) {
        delete event.request.data;
        delete event.request.cookies;
        if (event.request.url) {
          event.request.url = sanitizeUrl(event.request.url);
        }
        if (typeof event.request.query_string === 'string') {
          event.request.query_string = sanitizeUrl(`?${event.request.query_string}`).slice(1);
        }
        if (event.request.headers) {
          if (event.request.headers.authorization) {
            event.request.headers.authorization = '[REDACTED]';
          }
          if (event.request.headers.cookie) {
            event.request.headers.cookie = '[REDACTED]';
          }
        }
      }

      if (event.extra) {
        event.extra = sanitizeLogValue(event.extra);
      }

      return event;
    },
  });

  _initialised = true;
  logger.info(
    { telemetry: 'sentry', enabled: true, environment: env, otelConnected: true },
    '[Sentry] Initialised successfully'
  );
};

/**
 * Captures server errors (5xx / unexpected) in Sentry without duplicating events
 * already captured by `Sentry.setupExpressErrorHandler(app)`.
 */
export const captureSentryException = (
  err,
  { status = 500, errorContext = {}, userId, correlationId, existingEventId } = {}
) => {
  if (!process.env.SENTRY_DSN) {
    return { captured: false, reason: 'SENTRY_DSN not configured' };
  }

  if (status < 500) {
    return { captured: false, reason: '4xx client error excluded' };
  }

  if (existingEventId) {
    return { captured: true, eventId: existingEventId };
  }

  try {
    let eventId;
    const otelCtx = getActiveTraceContext();

    Sentry.withScope((scope) => {
      if (correlationId) scope.setTag('correlation.id', correlationId);
      if (otelCtx) {
        scope.setTag('trace.id', otelCtx.traceId);
        scope.setTag('span.id', otelCtx.spanId);
      }
      if (userId) scope.setUser({ id: userId });

      scope.setExtras(
        sanitizeLogValue({
          statusCode: status,
          method: errorContext.method,
          url: errorContext.url,
          route: errorContext.route,
          errorName: errorContext.errorName,
          errorCode: errorContext.errorCode,
          ...(errorContext.query ? { query: errorContext.query } : {}),
          ...(errorContext.params ? { params: errorContext.params } : {}),
        })
      );

      eventId = Sentry.captureException(err);
    });

    return {
      captured: true,
      ...(eventId ? { eventId } : {}),
    };
  } catch (sentryErr) {
    return {
      captured: false,
      reason: sentryErr?.message || 'Sentry capture failed',
    };
  }
};

export { Sentry };

/** True after initSentry() has been called (even if DSN was absent). */
export const isSentryReady = () => _initialised;

export default {
  initSentry,
  captureSentryException,
  Sentry,
  isSentryReady,
};
