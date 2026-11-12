
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { EventEmitter } from 'node:events';

describe('Sentry Dashboard Telemetry Suite', () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    vi.resetModules();
    process.env = { ...originalEnv };
    delete process.env.SENTRY_DSN;
    delete process.env.OTEL_LOG_SPANS;
    delete process.env.OTEL_LOG_METRICS;
    delete process.env.SENTRY_RUNTIME_METRICS_INTERVAL_MS;
  });

  afterEach(() => {
    process.env = originalEnv;
    vi.restoreAllMocks();
  });

  it('registers Pino logs + NodeRuntimeMetrics integrations and scrubs sensitive log attributes in beforeSendLog', async () => {
    let capturedConfig = null;
    const integrationNames = [];

    vi.doMock('@sentry/node', async (importOriginal) => {
      const actual = await importOriginal();
      return {
        ...actual,
        init: vi.fn((opts) => {
          capturedConfig = opts;
          for (const integ of opts.integrations || []) {
            if (integ?.name) integrationNames.push(integ.name);
          }
        }),
        isInitialized: vi.fn(() => true),
      };
    });

    process.env.SENTRY_DSN = 'https://public@o1.ingest.sentry.io/123';
    process.env.SENTRY_RUNTIME_METRICS_INTERVAL_MS = '2500';

    const { initSentry } = await import('../../config/sentry.js');
    initSentry();

    expect(capturedConfig).toBeTruthy();
    expect(capturedConfig.enableLogs).toBe(true);
    expect(capturedConfig.enableOpenTelemetrySetup).toBe(false);
    expect(integrationNames).toContain('OpenTelemetry');
    expect(integrationNames).toContain('Pino');
    expect(integrationNames).toContain('NodeRuntimeMetrics');

    // Drops verbose OTel mirror logs so Sentry Logs doesn't duplicate OTLP traces/metrics
    expect(
      capturedConfig.beforeSendLog({ level: 'info', message: '[OTel Span] SERVER GET /health', attributes: { otelSpan: {} } })
    ).toBeNull();
    expect(
      capturedConfig.beforeSendLog({ level: 'info', message: '[OTel Metrics] exported 2 metric(s)', attributes: { otelMetrics: [] } })
    ).toBeNull();

    // Scrubs sensitive attribute keys while preserving telemetry & safe business fields
    const sanitized = capturedConfig.beforeSendLog({
      level: 'info',
      message: 'User action',
      attributes: {
        secretToken: 'top-secret',
        password: 'pw',
        userPin: '1234',
        authorization: 'Bearer xyz',
        pincode: '560001',
        traceId: 'abc123',
        spanId: 'def456',
        correlationId: 'corr-1',
        nested: { accessToken: 'tok', safeField: 'ok' },
      },
    });

    expect(sanitized.attributes.secretToken).toBe('[Filtered]');
    expect(sanitized.attributes.password).toBe('[Filtered]');
    expect(sanitized.attributes.userPin).toBe('[Filtered]');
    expect(sanitized.attributes.authorization).toBe('[Filtered]');
    expect(sanitized.attributes.nested.accessToken).toBe('[Filtered]');
    expect(sanitized.attributes.nested.safeField).toBe('ok');
    expect(sanitized.attributes.pincode).toBe('560001');
    expect(sanitized.attributes.traceId).toBe('abc123');
    expect(sanitized.attributes.correlationId).toBe('corr-1');
  });

  it('forwards withSpan operation duration and count to Sentry.metrics for both ok and error runs', async () => {
    const distSpy = vi.fn();
    const countSpy = vi.fn();

    vi.doMock('@sentry/node', async (importOriginal) => {
      const actual = await importOriginal();
      return {
        ...actual,
        isInitialized: vi.fn(() => true),
        metrics: {
          ...actual.metrics,
          distribution: distSpy,
          count: countSpy,
        },
      };
    });

    process.env.SENTRY_DSN = 'https://public@o1.ingest.sentry.io/123';
    const { withSpan } = await import('../../config/opentelemetry.js');

    const val = await withSpan('auth.jwt.sign', { user: 'u1' }, async () => 'signed-token');
    expect(val).toBe('signed-token');

    await expect(
      withSpan('auth.bcrypt.compare', async () => {
        throw new Error('hash mismatch');
      })
    ).rejects.toThrow('hash mismatch');

    expect(distSpy).toHaveBeenCalledWith(
      'app.operation.duration',
      expect.any(Number),
      expect.objectContaining({
        unit: 'millisecond',
        attributes: { 'operation.name': 'auth.jwt.sign', 'operation.status': 'ok' },
      })
    );
    expect(countSpy).toHaveBeenCalledWith(
      'app.operation.count',
      1,
      expect.objectContaining({
        attributes: { 'operation.name': 'auth.jwt.sign', 'operation.status': 'ok' },
      })
    );
    expect(countSpy).toHaveBeenCalledWith(
      'app.operation.count',
      1,
      expect.objectContaining({
        attributes: { 'operation.name': 'auth.bcrypt.compare', 'operation.status': 'error' },
      })
    );
  });

  it('records HTTP request duration, request count, and 5xx error count to Sentry.metrics', async () => {
    const distSpy = vi.fn();
    const countSpy = vi.fn();

    vi.doMock('@sentry/node', async (importOriginal) => {
      const actual = await importOriginal();
      return {
        ...actual,
        isInitialized: vi.fn(() => true),
        metrics: {
          ...actual.metrics,
          distribution: distSpy,
          count: countSpy,
        },
      };
    });

    process.env.SENTRY_DSN = 'https://public@o1.ingest.sentry.io/123';
    const { createHttpLogger } = await import('../../middlewares/pinoHttp.middleware.js');
    const mw = createHttpLogger();

    const triggerReq = (statusCode, routePath) => {
      const req = new EventEmitter();
      req.method = 'POST';
      req.url = routePath;
      req.baseUrl = '/api/auth';
      req.route = { path: '/login' };
      req.headers = {};
      req.socket = { remoteAddress: '127.0.0.1' };
      const res = new EventEmitter();
      res.statusCode = statusCode;
      res.getHeader = () => undefined;
      res.setHeader = () => {};
      res.end = () => {};
      mw(req, res, () => {
        res.emit('finish');
      });
    };

    triggerReq(200, '/api/auth/login');
    triggerReq(503, '/api/auth/login');

    expect(countSpy).toHaveBeenCalledWith(
      'http.server.requests',
      1,
      expect.objectContaining({
        attributes: expect.objectContaining({
          method: 'POST',
          route: '/api/auth/login',
          status_code: '200',
          status_class: '2xx',
        }),
      })
    );
    expect(countSpy).toHaveBeenCalledWith(
      'http.server.errors',
      1,
      expect.objectContaining({
        attributes: expect.objectContaining({
          method: 'POST',
          route: '/api/auth/login',
          status_code: '503',
        }),
      })
    );
    expect(distSpy).toHaveBeenCalledWith(
      'http.server.request.duration',
      expect.any(Number),
      expect.objectContaining({ unit: 'millisecond' })
    );
  });

  it('keeps local terminal OTel span logging disabled by default unless OTEL_LOG_SPANS=true', async () => {
    process.env.NODE_ENV = 'development';
    delete process.env.VITEST;
    process.env.OTEL_PROMETHEUS_ENABLED = 'false';
    const hookKey = Symbol.for('pyv.otel.esmHookRegistered');
    const prevHookState = globalThis[hookKey];
    globalThis[hookKey] = true;

    const { exporterMode, sdk } = await import('../../instrumentation.js');
    try {
      expect(exporterMode).not.toContain('Pino');
      expect(['SentryOTLP', 'noop']).toContain(exporterMode);
    } finally {
      globalThis[hookKey] = prevHookState;
      await sdk?.shutdown?.().catch(() => {});
    }
  });

  it('formats Pino log timestamps and Sentry IST context in UTC+05:30 regardless of host TZ', async () => {
    process.env.TZ = 'UTC';
    const { formatIstIsoTimestamp, createPinoLogger } = await import('../../utils/logger.js');

    expect(formatIstIsoTimestamp('2026-11-10T12:11:00.250Z')).toBe('2026-11-10T17:41:00.250+05:30');
    expect(formatIstIsoTimestamp(new Date('2026-11-10T18:45:00.000Z'))).toBe('2026-11-11T00:15:00.000+05:30');

    const lines = [];
    const prodLogger = createPinoLogger('production', {
      write(chunk) {
        for (const raw of chunk.toString().trim().split('\n').filter(Boolean)) {
          lines.push(JSON.parse(raw));
        }
      },
    });
    prodLogger.info({ when: new Date('2026-11-10T12:00:00.000Z') }, 'ist check');
    expect(lines).toHaveLength(1);
    expect(lines[0].time).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}\+05:30$/);
    expect(lines[0].when).toBe('2026-11-10T17:30:00.000+05:30');

    let capturedConfig = null;
    vi.doMock('@sentry/node', async (importOriginal) => {
      const actual = await importOriginal();
      return {
        ...actual,
        init: vi.fn((opts) => {
          capturedConfig = opts;
        }),
        isInitialized: vi.fn(() => true),
      };
    });

    process.env.SENTRY_DSN = 'https://public@o1.ingest.sentry.io/123';
    const { initSentry } = await import('../../config/sentry.js');
    initSentry();

    // 2026-11-10T12:11:00Z in Sentry seconds -> 1794312660 (Wait: let's use exact Date.parse / 1000)
    const epochSec = Date.parse('2026-11-10T12:11:00.000Z') / 1000;
    const processedLog = capturedConfig.beforeSendLog({
      level: 'info',
      message: 'IST log check',
      timestamp: epochSec,
      attributes: {},
    });
    expect(processedLog.timestamp).toBe(epochSec);
    expect(processedLog.attributes.timestamp_ist).toBe('2026-11-10T17:41:00.000+05:30');
    expect(processedLog.attributes.timezone).toBe('Asia/Kolkata (+05:30)');

    const processedEvent = capturedConfig.beforeSend({
      timestamp: epochSec,
      tags: {},
    });
    expect(processedEvent.timestamp).toBe(epochSec);
    expect(processedEvent.tags.timezone).toBe('Asia/Kolkata');
    expect(processedEvent.contexts.timezone).toEqual({
      name: 'Asia/Kolkata',
      offset: '+05:30',
      timestamp_ist: '2026-11-10T17:41:00.000+05:30',
    });
  });
});
