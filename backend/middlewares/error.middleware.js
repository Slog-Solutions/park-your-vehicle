import { asyncHandler } from '../utils/asyncHandler.js';
import { logger, sanitizeUrl } from '../utils/logger.js';
import multer from 'multer';
import { captureSentryException } from '../config/sentry.js';
import { getActiveTraceContext, recordSpanException } from '../config/opentelemetry.js';

/**
 * Re-export asyncHandler for 100% backward compatibility with existing controller imports.
 */
export { asyncHandler };

/**
 * 404 Not Found handler.
 * Preserves 100% backward compatibility with index.js root HTML response and 404 JSON schema.
 */
export const notFoundHandler = (req, res, next) => {
  if (req.path === '/' || req.path === '') {
    return res.status(200).send(
      `<div style="font-family: system-ui, Arial; padding: 24px">
        <h2>ParkYourVehicle backend is running ✅</h2>
        <p>Open <a href="/api-docs">/api-docs</a> for Swagger UI.</p>
      </div>`
    );
  }
  return res.status(404).json({ message: 'Not Found', path: req.path });
};

/**
 * Centralized Global Express Error Handler middleware.
 * Integrates correlationId, OpenTelemetry trace context, and Sentry reporting
 * with Pino / Pino-HTTP without altering existing status codes or response payloads.
 */
// eslint-disable-next-line no-unused-vars
export const errorHandler = (err, req, res, next) => {
  const isMulter = err instanceof multer.MulterError;
  const status = isMulter ? 400 : (err?.status || 500);

  const correlationId = req?.correlationId || req?.headers?.['x-correlation-id'];
  const userId = req?.user?._id?.toString?.() || req?.user?.id?.toString?.();
  const matchedRoute = req?.route?.path ? `${req.baseUrl || ''}${req.route.path}` : undefined;
  const otelCtx = getActiveTraceContext();

  const errorContext = {
    ...(correlationId ? { correlationId } : {}),
    ...(otelCtx ? { traceId: otelCtx.traceId, spanId: otelCtx.spanId } : {}),
    statusCode: status,
    errorName: err?.name || 'Error',
    ...(err?.code ? { errorCode: err.code } : {}),
    ...(req?.method ? { method: req.method } : {}),
    ...(req?.originalUrl || req?.url ? { url: sanitizeUrl(req.originalUrl || req.url) } : {}),
    ...(matchedRoute ? { route: matchedRoute } : {}),
    ...(req?.path ? { path: req.path } : {}),
    ...(req?.ip ? { ip: req.ip } : {}),
    ...(userId ? { userId } : {}),
    ...(req?.query && Object.keys(req.query).length > 0 ? { query: req.query } : {}),
    ...(req?.params && Object.keys(req.params).length > 0 ? { params: req.params } : {}),
  };

  // Mark active OpenTelemetry span as ERROR and attach exception details for 5xx failures
  if (status >= 500) {
    recordSpanException(err);
  }

  // Capture in Sentry for 5xx failures (reuses res.sentry if setupExpressErrorHandler already captured)
  const sentryResult = captureSentryException(err, {
    status,
    errorContext,
    userId,
    correlationId,
    existingEventId: res?.sentry,
  });

  if (status >= 500 || sentryResult.captured) {
    errorContext.sentry = sentryResult;
  }

  if (res) {
    res.err = err;
    if (sentryResult.eventId && !res.sentry) {
      res.sentry = sentryResult.eventId;
    }
    res.locals = res.locals || {};
    res.locals.errorContext = errorContext;
  }

  // Avoid duplicate logging if pino-http will automatically log the errored request on finish
  const willBeLoggedByPinoHttp = Boolean(
    req?.log && (process.env.NODE_ENV !== 'test' || process.env.PINO_HTTP_TEST_LOGGING === 'true')
  );
  if (!willBeLoggedByPinoHttp) {
    const logMethod = status >= 500 ? 'error' : 'warn';
    logger[logMethod](
      { err, ...errorContext },
      `[Global Error Handler] ${err?.message || err}`
    );
  }

  if (isMulter) {
    let msg = `Upload error: ${err.message}`;
    if (err.code === 'LIMIT_FILE_SIZE') {
      msg = 'File size too large. Each photo must be under 10MB.';
    } else if (err.code === 'LIMIT_UNEXPECTED_FILE' || err.code === 'LIMIT_FILE_COUNT') {
      msg = 'Too many photos uploaded. Maximum 10 photos are allowed.';
    }
    return res.status(400).json({
      message: msg,
      code: err.code,
      status: 400,
    });
  }

  const isProd = process.env.NODE_ENV === 'production';
  res.status(status).json({
    message: status >= 500 && isProd ? 'Internal server error' : (err?.message || 'Server Error'),
    status,
  });
};

export default {
  asyncHandler,
  notFoundHandler,
  errorHandler,
};
