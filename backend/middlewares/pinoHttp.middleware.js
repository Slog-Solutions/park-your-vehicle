import crypto from 'node:crypto';
import pino from 'pino';
import pinoHttp from 'pino-http';
import * as Sentry from '@sentry/node';
import { pinoLogger, sanitizeLogValue, sanitizeUrl } from '../utils/logger.js';
import { correlationIdMiddleware } from './correlationId.middleware.js';
import { recordHttpMetrics, trackActiveHttpRequest } from '../config/opentelemetry.js';

const resolveLowCardinalityRoute = (req) => {
  if (req?.route?.path) {
    return `${req.baseUrl || ''}${req.route.path}`;
  }
  const p = req?.path;
  if (p === '/health' || p === '/api/health' || p === '/health/ready' || p === '/api/health/ready' || p === '/metrics') {
    return p;
  }
  return 'unmatched';
};

/**
 * Factory to create a configured pino-http Express middleware.
 * Automatically logs incoming HTTP requests and outgoing responses with:
 * - correlationId (carried via logContext & X-Correlation-Id header)
 * - HTTP method, URL, statusCode & responseTime
 * - detailed error context (errorName, errorCode, userId, query, params, serialized err stack)
 * - strict exclusion/redaction of auth headers, cookies, bodies, and secrets
 */
export const createHttpLogger = (customLogger = pinoLogger, options = {}) => {
  const {
    autoLogging: customAutoLogging,
    ...restOptions
  } = options;

  const autoLogging = customAutoLogging !== undefined
    ? customAutoLogging
    : (process.env.NODE_ENV !== 'test' || process.env.PINO_HTTP_TEST_LOGGING === 'true');

  const middleware = pinoHttp({
    logger: customLogger,
    autoLogging,
    genReqId: (req) =>
      req.correlationId || req.headers?.['x-correlation-id'] || crypto.randomUUID(),
    serializers: {
      req: (req) => ({
        correlationId: req.correlationId || req.id,
        method: req.method,
        url: sanitizeUrl(req.originalUrl || req.url),
        remoteAddress: req.remoteAddress || req.ip,
      }),
      res: (res) => ({
        statusCode: res.statusCode,
      }),
      err: (err) => sanitizeLogValue(pino.stdSerializers.err(err)),
    },
    customReceivedObject: (req) => ({
      method: req.method,
      url: sanitizeUrl(req.originalUrl || req.url),
    }),
    customSuccessObject: (req, res, val) => ({
      ...val,
      method: req.method,
      url: sanitizeUrl(req.originalUrl || req.url),
      statusCode: res.statusCode,
      ...(req.user?._id || req.user?.id ? { userId: (req.user._id || req.user.id).toString() } : {}),
    }),
    customErrorObject: (req, res, err, val) => {
      const errorCtx = res?.locals?.errorContext || {};
      return {
        ...val,
        method: req.method,
        url: sanitizeUrl(req.originalUrl || req.url),
        statusCode: res.statusCode,
        errorName: errorCtx.errorName || err?.name || 'Error',
        ...(errorCtx.errorCode || err?.code ? { errorCode: errorCtx.errorCode || err.code } : {}),
        ...(errorCtx.userId || req.user?._id || req.user?.id
          ? { userId: errorCtx.userId || (req.user._id || req.user.id).toString() }
          : {}),
        ...(errorCtx.ip || req.ip ? { ip: errorCtx.ip || req.ip } : {}),
        ...(errorCtx.route ? { route: errorCtx.route } : {}),
        ...(errorCtx.query ? { query: errorCtx.query } : {}),
        ...(errorCtx.params ? { params: errorCtx.params } : {}),
        ...(errorCtx.sentry ? { sentry: errorCtx.sentry } : {}),
      };
    },
    customLogLevel: (req, res, err) => {
      if (res.statusCode >= 500) return 'error';
      if (err && res.statusCode < 400) return 'error';
      if (res.statusCode >= 400) return 'warn';
      return 'info';
    },
    customReceivedMessage: (req) =>
      `Incoming request: ${req.method} ${sanitizeUrl(req.originalUrl || req.url)}`,
    customSuccessMessage: (req, res, responseTime) =>
      `Request completed: ${req.method} ${sanitizeUrl(req.originalUrl || req.url)} ${res.statusCode} (${responseTime}ms)`,
    customErrorMessage: (req, res, err) =>
      `Request failed: ${req.method} ${sanitizeUrl(req.originalUrl || req.url)} ${res.statusCode} - ${err.message}`,
    ...restOptions,
  });

  return (req, res, next) => {
    const startNs = process.hrtime.bigint();
    const method = req?.method || 'UNKNOWN';
    let finished = false;

    trackActiveHttpRequest(1, method);

    const recordOnce = () => {
      if (finished) return;
      finished = true;
      trackActiveHttpRequest(-1, method);

      const durationMs = Number(process.hrtime.bigint() - startNs) / 1e6;
      const route = resolveLowCardinalityRoute(req);
      const statusCode = res?.statusCode || 0;

      recordHttpMetrics({ method, route, statusCode, durationMs });

      if (process.env.SENTRY_DSN && Sentry.isInitialized?.() && Sentry.metrics) {
        try {
          const statusClass =
            statusCode >= 500
              ? '5xx'
              : statusCode >= 400
                ? '4xx'
                : statusCode >= 300
                  ? '3xx'
                  : statusCode >= 200
                    ? '2xx'
                    : 'unknown';
          const statusStr = String(statusCode);
          if (typeof Sentry.metrics.distribution === 'function') {
            Sentry.metrics.distribution('http.server.request.duration', durationMs, {
              unit: 'millisecond',
              attributes: { method, route, status_code: statusStr },
            });
          }
          if (typeof Sentry.metrics.count === 'function') {
            Sentry.metrics.count('http.server.requests', 1, {
              attributes: { method, route, status_code: statusStr, status_class: statusClass },
            });
            if (statusCode >= 500) {
              Sentry.metrics.count('http.server.errors', 1, {
                attributes: { method, route, status_code: statusStr },
              });
            }
          }
        } catch {
          // Ignore Sentry metric errors
        }
      }
    };

    if (res && typeof res.once === 'function') {
      res.once('finish', recordOnce);
      res.once('close', recordOnce);
    }

    return correlationIdMiddleware(req, res, () => middleware(req, res, next));
  };
};

export const httpLogger = createHttpLogger();

export default httpLogger;
