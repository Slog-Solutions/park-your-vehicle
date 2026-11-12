import { describe, it, expect, vi, afterEach } from 'vitest';
import express from 'express';
import request from 'supertest';
import mongoose from 'mongoose';

// Allow vi.spyOn on Sentry namespace methods in ESM Vitest
vi.mock('@sentry/node', async (importOriginal) => {
  const actual = await importOriginal();
  return { ...actual };
});

import {
  logger,
  pinoLogger,
  pinoInstance,
  createPinoLogger,
  logContext,
} from '../../utils/logger.js';
import { httpLogger, createHttpLogger } from '../../middlewares/pinoHttp.middleware.js';
import { correlationIdMiddleware } from '../../middlewares/correlationId.middleware.js';
import { errorHandler } from '../../middlewares/error.middleware.js';

const createJsonMemoryStream = () => {
  const entries = [];
  return {
    entries,
    stream: {
      write(chunk) {
        const lines = chunk.toString().trim().split('\n').filter(Boolean);
        for (const line of lines) {
          entries.push(JSON.parse(line));
        }
      },
    },
  };
};

describe('Pino & Pino-HTTP Production Logging Suite', () => {
  describe('Pino Core Logger (backend/utils/logger.js)', () => {
    it('should export valid pino instance and standard logging methods', () => {
      expect(pinoLogger).toBeDefined();
      expect(pinoInstance).toBe(pinoLogger);
      expect(logger.pino).toBe(pinoLogger);
      expect(typeof logger.info).toBe('function');
      expect(typeof logger.warn).toBe('function');
      expect(typeof logger.error).toBe('function');
      expect(typeof logger.debug).toBe('function');
      expect(typeof logger.child).toBe('function');
    });

    it('should route logger calls exclusively through pino without invoking console.*', () => {
      const consoleLogSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
      const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
      const pinoInfoSpy = vi.spyOn(pinoLogger, 'info').mockImplementation(() => {});
      const pinoWarnSpy = vi.spyOn(pinoLogger, 'warn').mockImplementation(() => {});
      const pinoErrorSpy = vi.spyOn(pinoLogger, 'error').mockImplementation(() => {});
      const pinoDebugSpy = vi.spyOn(pinoLogger, 'debug').mockImplementation(() => {});

      logger.info('Structured info log', { feature: 'logging' });
      logger.warn('Structured warn log');
      logger.error('Structured error log', new Error('Test failure'));

      const origEnv = process.env.NODE_ENV;
      process.env.NODE_ENV = 'development';
      logger.debug('Structured debug log');
      process.env.NODE_ENV = origEnv;

      expect(pinoInfoSpy).toHaveBeenCalledTimes(1);
      expect(pinoWarnSpy).toHaveBeenCalledTimes(1);
      expect(pinoErrorSpy).toHaveBeenCalledTimes(1);
      expect(pinoDebugSpy).toHaveBeenCalledTimes(1);

      expect(consoleLogSpy).not.toHaveBeenCalled();
      expect(consoleErrorSpy).not.toHaveBeenCalled();

      consoleLogSpy.mockRestore();
      consoleErrorSpy.mockRestore();
      pinoInfoSpy.mockRestore();
      pinoWarnSpy.mockRestore();
      pinoErrorSpy.mockRestore();
      pinoDebugSpy.mockRestore();
    });

    it('should emit valid JSON logs in production mode', () => {
      const { entries, stream } = createJsonMemoryStream();
      const prodLogger = createPinoLogger('production', stream);

      prodLogger.info({ userId: 'u_123', action: 'park_search' }, 'Search executed');
      prodLogger.error({ err: new Error('DB timeout') }, 'Query failed');

      expect(entries.length).toBe(2);
      expect(entries[0]).toMatchObject({
        level: 'INFO',
        userId: 'u_123',
        action: 'park_search',
        msg: 'Search executed',
      });
      expect(typeof entries[0].time).toBe('string');

      expect(entries[1]).toMatchObject({
        level: 'ERROR',
        msg: 'Query failed',
      });
      expect(entries[1].err.message).toBe('DB timeout');
      expect(entries[1].err.stack).toBeDefined();
    });

    it('should configure readable pretty logger in development mode without throwing', () => {
      expect(() => {
        const devLogger = createPinoLogger('development');
        expect(devLogger).toBeDefined();
        expect(typeof devLogger.info).toBe('function');
      }).not.toThrow();
    });

    it('should redact passwords, tokens, OTPs, secrets, and sensitive banking info', () => {
      const { entries, stream } = createJsonMemoryStream();
      const prodLogger = createPinoLogger('production', stream);

      prodLogger.info({
        email: 'user@example.com',
        password: 'SuperSecretPassword123',
        token: 'jwt_token_value',
        accessToken: 'access_abc',
        refreshToken: 'refresh_xyz',
        otp: '654321',
        secret: 'webhook_secret',
        user: {
          password: 'nested_password',
          bankDetails: { accountNumber: '1234567890' },
        },
      }, 'User payload check');

      expect(entries.length).toBe(1);
      const log = entries[0];
      expect(log.email).toBe('user@example.com');
      expect(log.password).toBe('[REDACTED]');
      expect(log.token).toBe('[REDACTED]');
      expect(log.accessToken).toBe('[REDACTED]');
      expect(log.refreshToken).toBe('[REDACTED]');
      expect(log.otp).toBe('[REDACTED]');
      expect(log.secret).toBe('[REDACTED]');
      expect(log.user.password).toBe('[REDACTED]');
      expect(log.user.bankDetails).toBe('[REDACTED]');
    });

    it('should automatically inject correlationId from logContext via mixin without requestId', () => {
      const { entries, stream } = createJsonMemoryStream();
      const prodLogger = createPinoLogger('production', stream);

      logContext.run({ correlationId: 'corr-abc-123' }, () => {
        prodLogger.info('Inside async request scope');
      });

      expect(entries.length).toBe(1);
      expect(entries[0].correlationId).toBe('corr-abc-123');
      expect(entries[0].requestId).toBeUndefined();
    });

    it('should safely serialize Mongoose ObjectIds, Buffers, and circular references without crashing redaction', () => {
      const { entries, stream } = createJsonMemoryStream();
      const prodLogger = createPinoLogger('production', stream);

      const oid = new mongoose.Types.ObjectId();
      const circular = { name: 'self' };
      circular.loop = circular;

      expect(() => {
        prodLogger.info({ detail: oid, rawBuf: Buffer.from('hello'), circular }, 'Complex types test');
      }).not.toThrow();

      expect(entries.length).toBe(1);
      expect(entries[0].detail).toBe(oid.toString());
      expect(entries[0].rawBuf).toBe('[Buffer 5B]');
      expect(entries[0].circular.loop).toBe('[Circular]');
    });
  });

  describe('Pino-HTTP Middleware (backend/middlewares/pinoHttp.middleware.js)', () => {
    it('should export default httpLogger middleware', () => {
      expect(httpLogger).toBeDefined();
      expect(typeof httpLogger).toBe('function');
    });

    it('should log incoming request and outgoing response with consistent correlationId (no requestId), method, url, statusCode, and responseTime', async () => {
      const { entries, stream } = createJsonMemoryStream();
      const testPino = createPinoLogger('production', stream);
      const testHttpLogger = createHttpLogger(testPino, { autoLogging: true });

      const app = express();
      app.use(testHttpLogger);

      app.get('/api/test-success', (req, res) => {
        // Manual log inside route should automatically share the same correlationId
        testPino.info({ routeAction: 'fetch' }, 'Manual route log');
        res.status(200).json({ ok: true });
      });

      const res = await request(app)
        .get('/api/test-success')
        .set('Authorization', 'Bearer super-secret-jwt')
        .set('Cookie', 'accessToken=secret-cookie-val');

      expect(res.status).toBe(200);
      expect(res.body).toEqual({ ok: true });
      const correlationIdHeader = res.headers['x-correlation-id'];
      expect(correlationIdHeader).toBeDefined();
      expect(res.headers['x-request-id']).toBeUndefined();

      // Should have 3 logs: Incoming request, Manual route log, Request completed
      expect(entries.length).toBe(3);

      const [incomingLog, manualLog, completedLog] = entries;

      // Incoming log
      expect(incomingLog.level).toBe('INFO');
      expect(incomingLog.correlationId).toBe(correlationIdHeader);
      expect(incomingLog.requestId).toBeUndefined();
      expect(incomingLog.req.id).toBeUndefined();
      expect(incomingLog.method).toBe('GET');
      expect(incomingLog.url).toBe('/api/test-success');
      expect(incomingLog.msg).toContain('Incoming request: GET /api/test-success');

      // Manual log inside route carries identical correlationId
      expect(manualLog.correlationId).toBe(correlationIdHeader);
      expect(manualLog.requestId).toBeUndefined();
      expect(manualLog.msg).toBe('Manual route log');

      // Outgoing response log
      expect(completedLog.level).toBe('INFO');
      expect(completedLog.correlationId).toBe(correlationIdHeader);
      expect(completedLog.requestId).toBeUndefined();
      expect(completedLog.req.id).toBeUndefined();
      expect(completedLog.method).toBe('GET');
      expect(completedLog.url).toBe('/api/test-success');
      expect(completedLog.res.statusCode).toBe(200);
      expect(typeof completedLog.responseTime).toBe('number');
      expect(completedLog.msg).toContain('Request completed: GET /api/test-success 200');

      // Verify sensitive headers are never present anywhere in serialized JSON logs
      const rawJsonLogs = JSON.stringify(entries);
      expect(rawJsonLogs).not.toContain('super-secret-jwt');
      expect(rawJsonLogs).not.toContain('secret-cookie-val');
    });

    it('should propagate incoming X-Correlation-Id header across middleware, routes, and error handler', async () => {
      const { entries, stream } = createJsonMemoryStream();
      const testPino = createPinoLogger('production', stream);
      const testHttpLogger = createHttpLogger(testPino, { autoLogging: true });

      const app = express();
      app.use(correlationIdMiddleware);
      app.use(testHttpLogger);

      app.get('/api/users/:userId/crash', (req, res, next) => {
        req.user = { _id: 'seller_42' };
        testPino.info('Processing seller booking query');
        const err = new Error('Unexpected downstream failure');
        err.code = 'ERR_DOWNSTREAM';
        next(err);
      });

      const origEnv = process.env.NODE_ENV;
      const origFlag = process.env.PINO_HTTP_TEST_LOGGING;
      process.env.NODE_ENV = 'production';
      process.env.PINO_HTTP_TEST_LOGGING = 'true';

      app.use(errorHandler);

      const res = await request(app)
        .get('/api/users/u99/crash?filter=active&token=secret_query_token')
        .set('X-Correlation-Id', 'corr-external-trace-001');

      process.env.NODE_ENV = origEnv;
      if (origFlag === undefined) {
        delete process.env.PINO_HTTP_TEST_LOGGING;
      } else {
        process.env.PINO_HTTP_TEST_LOGGING = origFlag;
      }

      expect(res.status).toBe(500);
      expect(res.headers['x-correlation-id']).toBe('corr-external-trace-001');
      expect(res.headers['x-request-id']).toBeUndefined();

      expect(entries.length).toBe(3);
      const [incomingLog, manualLog, errorLog] = entries;

      expect(incomingLog.correlationId).toBe('corr-external-trace-001');
      expect(manualLog.correlationId).toBe('corr-external-trace-001');
      expect(errorLog.level).toBe('ERROR');
      expect(errorLog.correlationId).toBe('corr-external-trace-001');
      expect(errorLog.requestId).toBeUndefined();
      expect(errorLog.req.id).toBeUndefined();
      expect(errorLog.errorName).toBe('Error');
      expect(errorLog.errorCode).toBe('ERR_DOWNSTREAM');
      expect(errorLog.userId).toBe('seller_42');
      expect(errorLog.url).toBe('/api/users/u99/crash?filter=active&token=[REDACTED]');
      expect(errorLog.route).toBe('/api/users/:userId/crash');
      expect(errorLog.query).toEqual({ filter: 'active', token: '[REDACTED]' });
      expect(errorLog.err.message).toBe('Unexpected downstream failure');
      expect(errorLog.err.stack).toBeDefined();
      expect(JSON.stringify(entries)).not.toContain('secret_query_token');
    });

    it('should log failed 4xx requests at warn level with consistent correlationId', async () => {
      const { entries, stream } = createJsonMemoryStream();
      const testPino = createPinoLogger('production', stream);
      const testHttpLogger = createHttpLogger(testPino, { autoLogging: true });

      const app = express();
      app.use(testHttpLogger);
      app.get('/api/not-found-route', (req, res) => {
        res.status(404).json({ message: 'Not Found' });
      });

      const res = await request(app).get('/api/not-found-route');
      expect(res.status).toBe(404);

      const completedLog = entries[entries.length - 1];
      expect(completedLog.level).toBe('WARN');
      expect(completedLog.correlationId).toBe(res.headers['x-correlation-id']);
      expect(completedLog.requestId).toBeUndefined();
      expect(completedLog.res.statusCode).toBe(404);
      expect(typeof completedLog.responseTime).toBe('number');
    });

    it('should log unexpected 500 errors at error level with error details, correlationId, and no duplicate logs', async () => {
      const { entries, stream } = createJsonMemoryStream();
      const testPino = createPinoLogger('production', stream);
      const testHttpLogger = createHttpLogger(testPino, { autoLogging: true });

      const app = express();
      app.use(testHttpLogger);

      app.get('/api/unexpected-crash', (req, res, next) => {
        next(new Error('Database connection lost unexpectedly'));
      });

      const origEnv = process.env.NODE_ENV;
      const origFlag = process.env.PINO_HTTP_TEST_LOGGING;
      process.env.NODE_ENV = 'production';
      process.env.PINO_HTTP_TEST_LOGGING = 'true';

      app.use(errorHandler);

      const res = await request(app)
        .get('/api/unexpected-crash')
        .set('X-Correlation-Id', 'custom-trace-id-777');

      process.env.NODE_ENV = origEnv;
      if (origFlag === undefined) {
        delete process.env.PINO_HTTP_TEST_LOGGING;
      } else {
        process.env.PINO_HTTP_TEST_LOGGING = origFlag;
      }

      expect(res.status).toBe(500);
      expect(res.headers['x-correlation-id']).toBe('custom-trace-id-777');
      expect(res.headers['x-request-id']).toBeUndefined();

      // Expect strictly 2 logs from pino-http (Incoming + Request failed), NO duplicate manual error log!
      expect(entries.length).toBe(2);

      const errorLog = entries[1];
      expect(errorLog.level).toBe('ERROR');
      expect(errorLog.correlationId).toBe('custom-trace-id-777');
      expect(errorLog.requestId).toBeUndefined();
      expect(errorLog.req.id).toBeUndefined();
      expect(errorLog.method).toBe('GET');
      expect(errorLog.url).toBe('/api/unexpected-crash');
      expect(errorLog.res.statusCode).toBe(500);
      expect(typeof errorLog.responseTime).toBe('number');
      expect(errorLog.err).toBeDefined();
      expect(errorLog.err.message).toBe('Database connection lost unexpectedly');
      expect(errorLog.err.stack).toBeDefined();
    });
  });

  // ---------------------------------------------------------------------------
  // Sentry Integration
  // ---------------------------------------------------------------------------
  describe('Sentry Integration (backend/config/sentry.js)', () => {
    it('should warn and not crash when SENTRY_DSN is not set', async () => {
      const origDsn = process.env.SENTRY_DSN;
      delete process.env.SENTRY_DSN;

      const { initSentry, isSentryReady, Sentry } = await import('../../config/sentry.js');

      expect(typeof initSentry).toBe('function');
      expect(typeof Sentry).toBe('object');

      expect(() => initSentry()).not.toThrow();
      expect(isSentryReady()).toBe(true);

      if (origDsn !== undefined) process.env.SENTRY_DSN = origDsn;
    });

    it('should capture 500 errors in Sentry with correlationId & OTel context and attach sentry status to logs', async () => {
      const { Sentry } = await import('../../config/sentry.js');
      const otelApi = await import('@opentelemetry/api');

      const setTagMock = vi.fn();
      const setUserMock = vi.fn();
      const setExtrasMock = vi.fn();

      const withScopeSpy = vi.spyOn(Sentry, 'withScope').mockImplementation((cb) =>
        cb({ setTag: setTagMock, setUser: setUserMock, setExtras: setExtrasMock })
      );
      const captureSpy = vi.spyOn(Sentry, 'captureException').mockReturnValue('evt_test_999');
      vi.spyOn(otelApi.trace, 'getActiveSpan').mockReturnValue({
        isRecording: () => true,
        spanContext: () => ({
          traceId: '11112222333344445555666677778888',
          spanId: '9999aaaabbbbcccc',
        }),
      });

      const origDsn = process.env.SENTRY_DSN;
      process.env.SENTRY_DSN = 'https://fake@sentry.io/123';

      const { entries, stream } = createJsonMemoryStream();
      const testPino = createPinoLogger('production', stream);
      const testHttpLogger = createHttpLogger(testPino, { autoLogging: true });

      const app = express();
      app.use(testHttpLogger);
      app.get('/api/sentry-test', (req, res, next) => {
        req.user = { _id: 'seller_99' };
        next(new Error('Sentry test error'));
      });

      const origEnv = process.env.NODE_ENV;
      const origFlag = process.env.PINO_HTTP_TEST_LOGGING;
      process.env.NODE_ENV = 'production';
      process.env.PINO_HTTP_TEST_LOGGING = 'true';
      app.use(errorHandler);

      const res = await request(app)
        .get('/api/sentry-test')
        .set('X-Correlation-Id', 'sentry-corr-001');

      process.env.NODE_ENV = origEnv;
      if (origFlag === undefined) delete process.env.PINO_HTTP_TEST_LOGGING;
      else process.env.PINO_HTTP_TEST_LOGGING = origFlag;
      if (origDsn === undefined) delete process.env.SENTRY_DSN;
      else process.env.SENTRY_DSN = origDsn;

      expect(res.status).toBe(500);
      expect(withScopeSpy).toHaveBeenCalledTimes(1);
      expect(captureSpy).toHaveBeenCalledTimes(1);
      expect(setTagMock).toHaveBeenCalledWith('correlation.id', 'sentry-corr-001');
      expect(setTagMock).toHaveBeenCalledWith('trace.id', '11112222333344445555666677778888');
      expect(setTagMock).toHaveBeenCalledWith('span.id', '9999aaaabbbbcccc');
      expect(setUserMock).toHaveBeenCalledWith({ id: 'seller_99' });

      const errorLog = entries[entries.length - 1];
      expect(errorLog.sentry).toEqual({ captured: true, eventId: 'evt_test_999' });
      expect(errorLog.traceId).toBe('11112222333344445555666677778888');
      expect(errorLog.spanId).toBe('9999aaaabbbbcccc');

      vi.restoreAllMocks();
    });

    it('should not double-capture when res.sentry is already set by setupExpressErrorHandler', async () => {
      const { Sentry } = await import('../../config/sentry.js');
      const captureSpy = vi.spyOn(Sentry, 'captureException').mockReturnValue('evt_dup');

      const origDsn = process.env.SENTRY_DSN;
      process.env.SENTRY_DSN = 'https://fake@sentry.io/123';

      const { entries, stream } = createJsonMemoryStream();
      const testPino = createPinoLogger('production', stream);
      const testHttpLogger = createHttpLogger(testPino, { autoLogging: true });

      const app = express();
      app.use(testHttpLogger);
      app.get('/api/sentry-dedup', (req, res, next) => {
        res.sentry = 'evt_already_captured';
        next(new Error('Already captured by Sentry express handler'));
      });

      const origEnv = process.env.NODE_ENV;
      const origFlag = process.env.PINO_HTTP_TEST_LOGGING;
      process.env.NODE_ENV = 'production';
      process.env.PINO_HTTP_TEST_LOGGING = 'true';
      app.use(errorHandler);

      const res = await request(app).get('/api/sentry-dedup');

      process.env.NODE_ENV = origEnv;
      if (origFlag === undefined) delete process.env.PINO_HTTP_TEST_LOGGING;
      else process.env.PINO_HTTP_TEST_LOGGING = origFlag;
      if (origDsn === undefined) delete process.env.SENTRY_DSN;
      else process.env.SENTRY_DSN = origDsn;

      expect(res.status).toBe(500);
      expect(captureSpy).not.toHaveBeenCalled();
      expect(entries[entries.length - 1].sentry).toEqual({
        captured: true,
        eventId: 'evt_already_captured',
      });

      vi.restoreAllMocks();
    });

    it('should NOT call Sentry.withScope for 4xx client errors', async () => {
      const { Sentry } = await import('../../config/sentry.js');

      const withScopeSpy = vi.spyOn(Sentry, 'withScope').mockImplementation((cb) =>
        cb({ setTag: vi.fn(), setUser: vi.fn(), setExtras: vi.fn() })
      );

      const origDsn = process.env.SENTRY_DSN;
      process.env.SENTRY_DSN = 'https://fake@sentry.io/123';

      const { stream } = createJsonMemoryStream();
      const testPino = createPinoLogger('production', stream);
      const testHttpLogger = createHttpLogger(testPino, { autoLogging: true });

      const app = express();
      app.use(testHttpLogger);
      app.get('/api/404-sentry-test', (req, res, next) => {
        const err = new Error('Not found');
        err.status = 404;
        next(err);
      });

      const origEnv = process.env.NODE_ENV;
      const origFlag = process.env.PINO_HTTP_TEST_LOGGING;
      process.env.NODE_ENV = 'production';
      process.env.PINO_HTTP_TEST_LOGGING = 'true';
      app.use(errorHandler);

      const res = await request(app).get('/api/404-sentry-test');

      process.env.NODE_ENV = origEnv;
      if (origFlag === undefined) delete process.env.PINO_HTTP_TEST_LOGGING;
      else process.env.PINO_HTTP_TEST_LOGGING = origFlag;
      if (origDsn === undefined) delete process.env.SENTRY_DSN;
      else process.env.SENTRY_DSN = origDsn;

      expect(res.status).toBe(404);
      expect(withScopeSpy).not.toHaveBeenCalled();

      vi.restoreAllMocks();
    });
  });

  // ---------------------------------------------------------------------------
  // OpenTelemetry Integration
  // ---------------------------------------------------------------------------
  describe('OpenTelemetry Integration (opentelemetry.js + logger.js mixin + instrumentation.js)', () => {
    it('should inject traceId and spanId into Pino JSON logs when an active OTel span exists', async () => {
      const otelApi = await import('@opentelemetry/api');
      vi.spyOn(otelApi.trace, 'getActiveSpan').mockReturnValue({
        isRecording: () => true,
        spanContext: () => ({
          traceId: 'aabbccddeeff00112233445566778899',
          spanId: '0011223344556677',
          traceFlags: 1,
        }),
      });

      const { entries, stream } = createJsonMemoryStream();
      const prodLogger = createPinoLogger('production', stream);

      logContext.run({ correlationId: 'otel-corr-99' }, () => {
        prodLogger.info({ action: 'db_query' }, 'OTel span correlated log');
      });

      expect(entries.length).toBe(1);
      expect(entries[0]).toMatchObject({
        correlationId: 'otel-corr-99',
        traceId: 'aabbccddeeff00112233445566778899',
        spanId: '0011223344556677',
        action: 'db_query',
        msg: 'OTel span correlated log',
      });

      vi.restoreAllMocks();
    });

    it('should safely omit invalid traceId when OTel is not running', () => {
      const { entries, stream } = createJsonMemoryStream();
      const prodLogger = createPinoLogger('production', stream);

      logContext.run({ correlationId: 'otel-safety-test' }, () => {
        prodLogger.info('OTel not running');
      });

      expect(entries.length).toBe(1);
      expect(entries[0].correlationId).toBe('otel-safety-test');
      if (entries[0].traceId !== undefined) {
        expect(typeof entries[0].traceId).toBe('string');
        expect(entries[0].traceId).not.toBe('00000000000000000000000000000000');
      }
    });

    it('should annotate active span and record exceptions safely via opentelemetry helpers', async () => {
      const otelApi = await import('@opentelemetry/api');
      const { annotateActiveSpan, recordSpanException } = await import('../../config/opentelemetry.js');

      const setAttributeMock = vi.fn();
      const recordExceptionMock = vi.fn();
      const setStatusMock = vi.fn();

      vi.spyOn(otelApi.trace, 'getActiveSpan').mockReturnValue({
        isRecording: () => true,
        setAttribute: setAttributeMock,
        recordException: recordExceptionMock,
        setStatus: setStatusMock,
      });

      expect(annotateActiveSpan({ 'correlation.id': 'corr-span-1' })).toBe(true);
      expect(setAttributeMock).toHaveBeenCalledWith('correlation.id', 'corr-span-1');

      const err = new Error('OTel recorded failure');
      expect(recordSpanException(err)).toBe(true);
      expect(recordExceptionMock).toHaveBeenCalledWith(err);
      expect(setStatusMock).toHaveBeenCalledWith({
        code: otelApi.SpanStatusCode.ERROR,
        message: 'OTel recorded failure',
      });

      vi.restoreAllMocks();
    });

    it('should import instrumentation.js cleanly in ESM without Resource named-export errors and export PinoSpanExporter', async () => {
      const mod = await import('../../instrumentation.js');
      expect(mod).toBeDefined();
      expect(mod.PinoSpanExporter).toBeDefined();
      expect(typeof mod.PinoSpanExporter).toBe('function');
    });

    it('should export spans cleanly via PinoSpanExporter with sanitized URL attributes and error status', async () => {
      const { PinoSpanExporter } = await import('../../instrumentation.js');
      const errorSpy = vi.spyOn(pinoLogger, 'error').mockImplementation(() => {});

      const exporter = new PinoSpanExporter();
      const fakeErrorSpan = {
        name: 'GET /api/fail',
        kind: 1,
        duration: [0, 12_500_000],
        status: { code: 2, message: 'Boom' },
        parentSpanContext: { spanId: 'parent0001' },
        instrumentationScope: { name: '@opentelemetry/instrumentation-http' },
        spanContext: () => ({ traceId: 'trace-err-1', spanId: 'span-err-1' }),
        attributes: {
          'correlation.id': 'corr-otel-err-1',
          'url.full': 'http://localhost:5000/api/fail?token=super_secret_tok',
        },
        events: [{ name: 'exception', attributes: { 'exception.message': 'Boom' } }],
      };

      const exportCode = await new Promise((resolve) => {
        exporter.export([fakeErrorSpan], (res) => resolve(res.code));
      });

      expect(exportCode).toBe(0);
      expect(errorSpy).toHaveBeenCalledTimes(1);
      const [payload, msg] = errorSpy.mock.calls[0];
      expect(msg).toContain('[OTel Span] SERVER GET /api/fail (12.5ms) [ERROR]');
      expect(payload.correlationId).toBe('corr-otel-err-1');
      expect(payload.traceId).toBe('trace-err-1');
      expect(payload.spanId).toBe('span-err-1');
      expect(payload.parentSpanId).toBe('parent0001');
      expect(payload.otelSpan.attributes['url.full']).toBe(
        'http://localhost:5000/api/fail?token=[REDACTED]'
      );
      expect(JSON.stringify(payload)).not.toContain('super_secret_tok');

      errorSpy.mockRestore();
    });

    it('should execute sync & async operations in withSpan and record exceptions safely', async () => {
      const { withSpan } = await import('../../config/opentelemetry.js');

      const syncVal = withSpan('test.sync', { 'test.attr': 'ok' }, () => 42);
      expect(syncVal).toBe(42);

      const asyncVal = await withSpan('test.async', async () => 'done');
      expect(asyncVal).toBe('done');

      await expect(
        withSpan('test.fail', async () => {
          throw new Error('boom');
        })
      ).rejects.toThrow('boom');
    });

    it('should serialize Mongoose statements with key names only and no PII values', async () => {
      const { sanitizeDbStatement } = await import('../../instrumentation.js');

      const serialized = sanitizeDbStatement('findOne', {
        condition: { email: 'secret-user@example.com', password: 'raw-password' },
        options: { lean: true },
      });

      expect(serialized).toContain('findOne');
      expect(serialized).toContain('filterKeys=[email,password]');
      expect(serialized).toContain('options=[lean]');
      expect(serialized).not.toContain('secret-user@example.com');
      expect(serialized).not.toContain('raw-password');
    });

    it('should safely record HTTP metrics without throwing when OTel meter is inactive', async () => {
      const { recordHttpMetrics, trackActiveHttpRequest } = await import('../../config/opentelemetry.js');

      expect(() => {
        trackActiveHttpRequest(1, 'POST');
        recordHttpMetrics({ method: 'POST', route: '/api/auth/login', statusCode: 200, durationMs: 42.5 });
        recordHttpMetrics({ method: 'POST', route: '/api/auth/login', statusCode: 500, durationMs: 120.1 });
        trackActiveHttpRequest(-1, 'POST');
      }).not.toThrow();
    });
  });
});
