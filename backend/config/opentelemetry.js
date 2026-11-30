// backend/config/opentelemetry.js
// -------------------------------------------------
// Lightweight OpenTelemetry API helpers shared across the logging and
// middleware layers. Safe to import even when the OTel SDK is not started
// (e.g. unit tests) because @opentelemetry/api returns no-op stubs.
// -------------------------------------------------

import { trace, metrics, SpanStatusCode } from '@opentelemetry/api';
import * as Sentry from '@sentry/node';

const ZERO_TRACE_ID = '00000000000000000000000000000000';
const METER_NAME = 'pyv-backend';

let _httpDurationHist = null;
let _httpActiveCounter = null;
let _httpErrorCounter = null;
let _opDurationHist = null;

const getMetricInstruments = () => {
  if (!_httpDurationHist) {
    const meter = metrics.getMeter(METER_NAME);
    _httpDurationHist = meter.createHistogram('app.http.request.duration', {
      description: 'Duration of Express HTTP requests by matched route in milliseconds',
      unit: 'ms',
    });
    _httpActiveCounter = meter.createUpDownCounter('app.http.active_requests', {
      description: 'Number of active in-flight Express HTTP requests',
      unit: '{request}',
    });
    _httpErrorCounter = meter.createCounter('app.http.errors', {
      description: 'Total count of HTTP 5xx server error responses',
      unit: '{error}',
    });
    _opDurationHist = meter.createHistogram('app.operation.duration', {
      description: 'Duration of instrumented application operations in milliseconds',
      unit: 'ms',
    });
  }
  return {
    httpDurationHist: _httpDurationHist,
    httpActiveCounter: _httpActiveCounter,
    httpErrorCounter: _httpErrorCounter,
    opDurationHist: _opDurationHist,
  };
};

/**
 * Returns { traceId, spanId } for the currently active recording span,
 * or null if no active OTel span exists.
 */
export const getActiveTraceContext = () => {
  try {
    const span = trace.getActiveSpan();
    if (!span?.isRecording?.()) return null;
    const ctx = span.spanContext();
    if (!ctx?.traceId || ctx.traceId === ZERO_TRACE_ID) return null;
    return {
      traceId: ctx.traceId,
      spanId: ctx.spanId,
    };
  } catch {
    return null;
  }
};

/**
 * Attaches key-value attributes onto the currently active OTel span (no-op if inactive).
 */
export const annotateActiveSpan = (attributes = {}) => {
  try {
    const span = trace.getActiveSpan();
    if (!span?.isRecording?.()) return false;
    for (const [key, value] of Object.entries(attributes)) {
      if (value !== undefined && value !== null && value !== '') {
        span.setAttribute(key, value);
      }
    }
    return true;
  } catch {
    return false;
  }
};

/**
 * Records an exception onto the currently active OTel span and marks status ERROR.
 */
export const recordSpanException = (err) => {
  try {
    const span = trace.getActiveSpan();
    if (!span?.isRecording?.()) return false;
    if (err instanceof Error || typeof err === 'string') {
      span.recordException(err);
    }
    span.setStatus({
      code: SpanStatusCode.ERROR,
      message: err?.message || String(err),
    });
    return true;
  } catch {
    return false;
  }
};

const sanitizeSpanAttrs = (attributes = {}) => {
  const cleaned = {};
  for (const [key, value] of Object.entries(attributes)) {
    if (value !== undefined && value !== null && value !== '') {
      cleaned[key] = value;
    }
  }
  return cleaned;
};

const recordOperationMetrics = (name, status, durationMs) => {
  getMetricInstruments().opDurationHist.record(durationMs, {
    'operation.name': name,
    'operation.status': status,
  });

  if (process.env.SENTRY_DSN && Sentry.isInitialized?.() && Sentry.metrics) {
    const attrs = { 'operation.name': name, 'operation.status': status };
    if (typeof Sentry.metrics.distribution === 'function') {
      Sentry.metrics.distribution('app.operation.duration', durationMs, {
        unit: 'millisecond',
        attributes: attrs,
      });
    }
    if (typeof Sentry.metrics.count === 'function') {
      Sentry.metrics.count('app.operation.count', 1, { attributes: attrs });
    }
  }
};

/**
 * Wraps a synchronous or asynchronous operation in an active OpenTelemetry span
 * and records its duration in `app.operation.duration`.
 * Safe no-op pass-through if OpenTelemetry is not started.
 */
export const withSpan = (name, attributesOrFn, maybeFn) => {
  const hasAttrs = typeof attributesOrFn !== 'function';
  const attributes = hasAttrs ? sanitizeSpanAttrs(attributesOrFn) : {};
  const fn = hasAttrs ? maybeFn : attributesOrFn;

  if (typeof fn !== 'function') {
    throw new TypeError('withSpan requires a callback function');
  }

  const tracer = trace.getTracer(METER_NAME);
  return tracer.startActiveSpan(name, { attributes }, (span) => {
    const startNs = process.hrtime.bigint();

    const finishSuccess = () => {
      try {
        const durationMs = Number(process.hrtime.bigint() - startNs) / 1e6;
        recordOperationMetrics(name, 'ok', durationMs);
        span.setStatus({ code: SpanStatusCode.OK });
      } catch {
        // Ignore telemetry metric/status failures
      } finally {
        span.end();
      }
    };

    const finishError = (err) => {
      try {
        const durationMs = Number(process.hrtime.bigint() - startNs) / 1e6;
        recordOperationMetrics(name, 'error', durationMs);
        if (err instanceof Error || typeof err === 'string') {
          span.recordException(err);
        }
        span.setStatus({
          code: SpanStatusCode.ERROR,
          message: err?.message || String(err),
        });
      } catch {
        // Ignore telemetry metric/status failures
      } finally {
        span.end();
      }
    };

    try {
      const result = fn(span);
      if (result && typeof result.then === 'function') {
        return result.then(
          (val) => {
            finishSuccess();
            return val;
          },
          (err) => {
            finishError(err);
            throw err;
          }
        );
      }
      finishSuccess();
      return result;
    } catch (err) {
      finishError(err);
      throw err;
    }
  });
};

/**
 * Increments or decrements the active HTTP request gauge.
 */
export const trackActiveHttpRequest = (delta = 1, method = 'UNKNOWN') => {
  try {
    getMetricInstruments().httpActiveCounter.add(delta, {
      'http.request.method': method,
    });
  } catch {
    // Ignore telemetry errors
  }
};

/**
 * Records HTTP request duration and error count metrics using low-cardinality route labels.
 */
export const recordHttpMetrics = ({ method, route, statusCode, durationMs }) => {
  try {
    const attrs = {
      'http.request.method': method || 'UNKNOWN',
      'http.route': route || 'unmatched',
      'http.response.status_code': Number(statusCode) || 0,
    };
    const { httpDurationHist, httpErrorCounter } = getMetricInstruments();
    if (Number.isFinite(durationMs) && durationMs >= 0) {
      httpDurationHist.record(durationMs, attrs);
    }
    if (Number(statusCode) >= 500) {
      httpErrorCounter.add(1, attrs);
    }
  } catch {
    // Ignore telemetry errors
  }
};

export default {
  getActiveTraceContext,
  annotateActiveSpan,
  recordSpanException,
  withSpan,
  trackActiveHttpRequest,
  recordHttpMetrics,
};
