import crypto from 'node:crypto';
import * as Sentry from '@sentry/node';
import { logContext } from '../utils/logger.js';
import { annotateActiveSpan, getActiveTraceContext } from '../config/opentelemetry.js';

/**
 * Correlation ID middleware.
 * - Extracts X-Correlation-Id from incoming request headers, or generates a UUID v4.
 * - Attaches req.correlationId.
 * - Sets X-Correlation-Id response header.
 * - Links correlationId onto active OpenTelemetry spans and Sentry isolation scope.
 * - Runs the remainder of the request inside AsyncLocalStorage (logContext) so all logs share correlationId.
 */
export const correlationIdMiddleware = (req, res, next) => {
  const rawCorr = req.headers?.['x-correlation-id'];
  const existingCorr = typeof rawCorr === 'string' && rawCorr.trim() ? rawCorr.trim() : null;

  const correlationId = req.correlationId || existingCorr || crypto.randomUUID();
  req.correlationId = correlationId;

  if (res && typeof res.setHeader === 'function' && !res.headersSent) {
    res.setHeader('X-Correlation-Id', correlationId);
  }

  // Annotate the active OTel span (when SDK is running) with correlationId
  annotateActiveSpan({ 'correlation.id': correlationId });

  // Propagate correlationId + OTel trace tags into Sentry request isolation scope
  if (process.env.SENTRY_DSN && Sentry.isInitialized?.()) {
    try {
      const scope = Sentry.getIsolationScope?.();
      if (scope) {
        scope.setTag('correlation.id', correlationId);
        const otelCtx = getActiveTraceContext();
        if (otelCtx) {
          scope.setTag('trace.id', otelCtx.traceId);
          scope.setTag('span.id', otelCtx.spanId);
        }
      }
    } catch {
      // Telemetry failures must never affect request handling
    }
  }

  const currentStore = logContext.getStore();
  if (currentStore?.correlationId === correlationId) {
    return next();
  }

  return logContext.run({ correlationId }, next);
};

export default correlationIdMiddleware;
