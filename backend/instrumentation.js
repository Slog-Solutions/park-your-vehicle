// backend/instrumentation.js
// -------------------------------------------------
// OpenTelemetry SDK bootstrap (Traces + Metrics + Runtime + DB/Redis/HTTP).
//
// IMPORTANT:
// 1. In Node.js ESM ("type": "module"), `@opentelemetry/instrumentation/hook.mjs`
//    MUST be registered before application modules (express, mongoose, mongodb,
//    ioredis, etc.) are imported. Both `node --import ./instrumentation.js index.js`
//    and the dynamic import bootstrap in `index.js` satisfy this guarantee.
// 2. Uses @opentelemetry/resources v2-compatible APIs re-exported from
//    `@opentelemetry/sdk-node` for Node.js v22 ESM compatibility.
// 3. Connects directly to Sentry OTLP traces when `SENTRY_DSN` is configured
//    so Sentry and OpenTelemetry share one unified TracerProvider and traceId.
// -------------------------------------------------

import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { register, createRequire } from 'node:module';
import dotenv from 'dotenv';
import * as Sentry from '@sentry/node';
import { NodeSDK, resources, tracing, metrics as sdkMetrics } from '@opentelemetry/sdk-node';
import { OTLPTraceExporter } from '@opentelemetry/exporter-trace-otlp-http';
import { OTLPMetricExporter } from '@opentelemetry/exporter-metrics-otlp-http';
import { PrometheusExporter } from '@opentelemetry/exporter-prometheus';

// Ensure .env variables are loaded before reading OTEL_* / SENTRY_DSN / NODE_ENV
dotenv.config({ quiet: true });
const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(__dirname, '.env'), quiet: true });

if (!process.env.TZ) {
  process.env.TZ = 'Asia/Kolkata';
}

// Resolve OTel plugins & import-in-the-middle through the installed metapackage trees
// so startup only loads instrumentations used by this backend (avoids loading ~35 unused plugins).
const rootRequire = createRequire(import.meta.url);
const autoInstrRequire = createRequire(rootRequire.resolve('@opentelemetry/auto-instrumentations-node'));
const otelInstrRequire = createRequire(rootRequire.resolve('@opentelemetry/instrumentation'));

const { createAddHookMessageChannel } = otelInstrRequire('import-in-the-middle');
const { HttpInstrumentation } = autoInstrRequire('@opentelemetry/instrumentation-http');
const { ExpressInstrumentation } = autoInstrRequire('@opentelemetry/instrumentation-express');
const { MongoDBInstrumentation } = autoInstrRequire('@opentelemetry/instrumentation-mongodb');
const { MongooseInstrumentation } = autoInstrRequire('@opentelemetry/instrumentation-mongoose');
const { IORedisInstrumentation } = autoInstrRequire('@opentelemetry/instrumentation-ioredis');
const { SocketIoInstrumentation } = autoInstrRequire('@opentelemetry/instrumentation-socket.io');
const { UndiciInstrumentation } = autoInstrRequire('@opentelemetry/instrumentation-undici');
const { RuntimeNodeInstrumentation } = autoInstrRequire('@opentelemetry/instrumentation-runtime-node');

const { defaultResource, resourceFromAttributes } = resources;
const {
  ConsoleSpanExporter,
  SimpleSpanProcessor,
  BatchSpanProcessor,
  NoopSpanProcessor,
  ParentBasedSampler,
  TraceIdRatioBasedSampler,
} = tracing;
const { PeriodicExportingMetricReader } = sdkMetrics;

const env = process.env.NODE_ENV || 'development';
const isProd = env === 'production';
const isTest = env === 'test' || Boolean(process.env.VITEST);
const serviceName = process.env.OTEL_SERVICE_NAME || 'pyv-backend';
const serviceVersion = process.env.SENTRY_RELEASE || process.env.npm_package_version || '1.0.0';
const otlpEndpoint = process.env.OTEL_EXPORTER_OTLP_ENDPOINT;
const sentryDsn = process.env.SENTRY_DSN;

// Register selective ESM loader hook once outside test runners so only instrumented
// libraries (express, mongoose, mongodb, ioredis, etc.) are intercepted without parsing all app files.
const ESM_HOOK_KEY = Symbol.for('pyv.otel.esmHookRegistered');
let waitForEsmHooks = null;
if (!isTest && !globalThis[ESM_HOOK_KEY]) {
  try {
    const { registerOptions, waitForAllMessagesAcknowledged } = createAddHookMessageChannel();
    register('@opentelemetry/instrumentation/hook.mjs', import.meta.url, registerOptions);
    waitForEsmHooks = waitForAllMessagesAcknowledged;
    globalThis[ESM_HOOK_KEY] = true;
  } catch (err) {
    process.stderr.write(`[OTel] ESM hook registration warning: ${err?.message}\n`);
  }
}

const SPAN_KIND_LABELS = {
  0: 'INTERNAL',
  1: 'SERVER',
  2: 'CLIENT',
  3: 'PRODUCER',
  4: 'CONSUMER',
};

const SPAN_STATUS_LABELS = {
  0: 'UNSET',
  1: 'OK',
  2: 'ERROR',
};

let loggerModulePromise = null;
const getLoggerModule = () => {
  if (!loggerModulePromise) {
    loggerModulePromise = import('./utils/logger.js');
  }
  return loggerModulePromise;
};

/**
 * Privacy-safe Mongoose statement serializer: records operation and top-level
 * filter/update/option key names only, never raw PII/credential values.
 */
export const sanitizeDbStatement = (operation, payload = {}) => {
  try {
    const parts = [String(operation || 'query')];
    if (payload?.condition && typeof payload.condition === 'object') {
      const keys = Object.keys(payload.condition);
      if (keys.length > 0) parts.push(`filterKeys=[${keys.join(',')}]`);
    }
    if (payload?.updates && typeof payload.updates === 'object') {
      const keys = Object.keys(payload.updates);
      if (keys.length > 0) parts.push(`updateKeys=[${keys.join(',')}]`);
    }
    if (payload?.options && typeof payload.options === 'object') {
      const keys = Object.keys(payload.options);
      if (keys.length > 0) parts.push(`options=[${keys.join(',')}]`);
    }
    if (Array.isArray(payload?.aggregatePipeline)) {
      const stages = payload.aggregatePipeline
        .map((s) => (s && typeof s === 'object' ? Object.keys(s)[0] : null))
        .filter(Boolean);
      if (stages.length > 0) parts.push(`stages=[${stages.join(',')}]`);
    }
    return parts.join(' ');
  } catch {
    return String(operation || 'query');
  }
};

/**
 * Custom OpenTelemetry SpanExporter that outputs concise, structured span logs
 * through the existing Pino logger (pretty-printed in dev, JSON in prod),
 * avoiding noisy raw console.dir dumps of process.command_args.
 */
class PinoSpanExporter {
  export(spans, resultCallback) {
    if (!Array.isArray(spans) || spans.length === 0) {
      resultCallback({ code: 0 });
      return;
    }

    getLoggerModule()
      .then(({ pinoLogger, sanitizeLogValue, sanitizeUrl, logContext }) => {
        const activeCorrId = logContext.getStore()?.correlationId;

        for (const span of spans) {
          const spanCtx = span.spanContext?.();
          if (!spanCtx?.traceId) continue;

          const parentSpanId = span.parentSpanContext?.spanId || span.parentSpanId;
          const hr = span.duration || [0, 0];
          const durationMs = Number((hr[0] * 1000 + hr[1] / 1e6).toFixed(2));
          const kind = SPAN_KIND_LABELS[span.kind] || 'INTERNAL';
          const statusCode = span.status?.code ?? 0;
          const status = SPAN_STATUS_LABELS[statusCode] || 'UNSET';
          const isError = statusCode === 2;

          const rawAttrs = span.attributes || {};
          const correlationId = rawAttrs['correlation.id'] || activeCorrId;

          const filteredAttrs = {};
          for (const [k, v] of Object.entries(rawAttrs)) {
            if (k.startsWith('network.peer.') || k === 'network.protocol.version') continue;
            if ((k === 'url.full' || k === 'url.path' || k === 'http.target') && typeof v === 'string') {
              filteredAttrs[k] = sanitizeUrl(v);
            } else {
              filteredAttrs[k] = sanitizeLogValue(v);
            }
          }

          const spanDetails = {
            name: span.name,
            kind,
            scope: span.instrumentationScope?.name,
            durationMs,
            status,
            ...(span.status?.message ? { statusMessage: span.status.message } : {}),
            ...(Object.keys(filteredAttrs).length > 0 ? { attributes: filteredAttrs } : {}),
            ...(Array.isArray(span.events) && span.events.length > 0
              ? {
                  events: span.events.map((evt) => ({
                    name: evt.name,
                    ...(evt.attributes ? { attributes: sanitizeLogValue(evt.attributes) } : {}),
                  })),
                }
              : {}),
          };

          const level = isError ? 'error' : (!isProd ? 'info' : 'debug');
          const logPayload = {
            ...(correlationId ? { correlationId } : {}),
            traceId: spanCtx.traceId,
            spanId: spanCtx.spanId,
            ...(parentSpanId ? { parentSpanId } : {}),
            otelSpan: spanDetails,
          };

          pinoLogger[level](
            logPayload,
            `[OTel Span] ${kind} ${span.name} (${durationMs}ms) [${status}]`
          );
        }

        resultCallback({ code: 0 });
      })
      .catch(() => {
        resultCallback({ code: 1 });
      });
  }

  shutdown() {
    return Promise.resolve();
  }

  forceFlush() {
    return Promise.resolve();
  }
}

/**
 * Optional compact metric exporter to Pino logs when OTEL_LOG_METRICS=true.
 */
class PinoMetricExporter {
  export(resourceMetrics, resultCallback) {
    getLoggerModule()
      .then(({ pinoLogger }) => {
        const summary = [];
        for (const sm of resourceMetrics?.scopeMetrics || []) {
          for (const metric of sm.metrics || []) {
            const name = metric?.descriptor?.name;
            const points = metric?.dataPoints || [];
            if (!name || points.length === 0) continue;
            const latest = points[points.length - 1];
            const val = latest?.value?.count !== undefined
              ? { count: latest.value.count, sum: Number((latest.value.sum || 0).toFixed(2)) }
              : latest?.value;
            summary.push({ name, unit: metric.descriptor.unit, value: val });
          }
        }
        if (summary.length > 0) {
          pinoLogger.info({ telemetry: 'otel-metrics', metrics: summary }, `[OTel Metrics] Snapshot (${summary.length} series)`);
        }
        resultCallback({ code: 0 });
      })
      .catch(() => resultCallback({ code: 1 }));
  }

  shutdown() {
    return Promise.resolve();
  }

  forceFlush() {
    return Promise.resolve();
  }
}

const parseSampleRate = () => {
  const raw = process.env.OTEL_TRACES_SAMPLER_ARG;
  if (raw !== undefined && raw !== '') {
    const parsed = Number(raw);
    if (Number.isFinite(parsed) && parsed >= 0 && parsed <= 1) {
      return parsed;
    }
  }
  return isProd ? 0.2 : 1.0;
};

const traceSampleRate = parseSampleRate();
const sampler = new ParentBasedSampler({
  root: new TraceIdRatioBasedSampler(traceSampleRate),
});

const resource = defaultResource().merge(
  resourceFromAttributes({
    'service.name': serviceName,
    'service.version': serviceVersion,
    'deployment.environment.name': env,
  })
);

const spanProcessors = [];
const exporterModes = [];
const metricReaders = [];
const metricModes = [];
let prometheusExporter = null;

if (isTest) {
  spanProcessors.push(new NoopSpanProcessor());
  exporterModes.push('test-noop');
  metricModes.push('test-disabled');
} else {
  if (otlpEndpoint) {
    const cleanEndpoint = otlpEndpoint.replace(/\/$/, '');
    const otlpExporter = new OTLPTraceExporter({
      url: `${cleanEndpoint}/v1/traces`,
    });
    spanProcessors.push(new BatchSpanProcessor(otlpExporter));
    exporterModes.push('OTLP');

    const otlpMetricExporter = new OTLPMetricExporter({
      url: `${cleanEndpoint}/v1/metrics`,
    });
    metricReaders.push(
      new PeriodicExportingMetricReader({
        exporter: otlpMetricExporter,
        exportIntervalMillis: Number(process.env.OTEL_METRIC_EXPORT_INTERVAL_MS) || 30000,
      })
    );
    metricModes.push('OTLP');
  }

  if (sentryDsn && process.env.OTEL_SENTRY_EXPORT !== 'false') {
    const sentryOtlpEndpoint = Sentry.getOtlpTracesEndpoint?.(sentryDsn);
    if (sentryOtlpEndpoint?.url) {
      spanProcessors.push(new BatchSpanProcessor(new OTLPTraceExporter(sentryOtlpEndpoint)));
      exporterModes.push('SentryOTLP');
    }
  }

  const rawConsoleMode = process.env.OTEL_CONSOLE_EXPORTER === 'raw';
  // Keep terminal logs clean by default — traces go to Sentry (OTLP).
  // Opt in to verbose per-span console output with OTEL_LOG_SPANS=true.
  const shouldLogSpans = process.env.OTEL_LOG_SPANS === 'true';

  if (rawConsoleMode) {
    spanProcessors.push(new SimpleSpanProcessor(new ConsoleSpanExporter()));
    exporterModes.push('ConsoleRaw');
  } else if (shouldLogSpans) {
    spanProcessors.push(new SimpleSpanProcessor(new PinoSpanExporter()));
    exporterModes.push('Pino');
  } else if (spanProcessors.length === 0) {
    // Keep TracerProvider active so traceId & spanId still propagate into Pino logs & Sentry
    spanProcessors.push(new NoopSpanProcessor());
    exporterModes.push('noop');
  }

  if (process.env.OTEL_PROMETHEUS_ENABLED !== 'false') {
    prometheusExporter = new PrometheusExporter({ preventServerStart: true });
    metricReaders.push(prometheusExporter);
    metricModes.push('Prometheus');
  }

  if (process.env.OTEL_LOG_METRICS === 'true') {
    metricReaders.push(
      new PeriodicExportingMetricReader({
        exporter: new PinoMetricExporter(),
        exportIntervalMillis: Number(process.env.OTEL_METRIC_EXPORT_INTERVAL_MS) || 30000,
      })
    );
    metricModes.push('Pino');
  }
}

const exporterMode = exporterModes.join('+') || 'noop';
const metricMode = metricModes.join('+') || 'disabled';

const sdk = new NodeSDK({
  resource,
  serviceName,
  sampler,
  spanProcessors,
  metricReaders,
  logRecordProcessors: [],
  instrumentations: [
    new HttpInstrumentation({
      ignoreIncomingRequestHook: (req) =>
        isProd && (req?.url === '/health' || req?.url === '/api/health'),
    }),
    new ExpressInstrumentation({
      ignoreLayersType: ['middleware'],
    }),
    new MongoDBInstrumentation({
      enhancedDatabaseReporting: false,
    }),
    new MongooseInstrumentation({
      dbStatementSerializer: sanitizeDbStatement,
    }),
    new IORedisInstrumentation(),
    new SocketIoInstrumentation(),
    new UndiciInstrumentation(),
    new RuntimeNodeInstrumentation({ enabled: !isTest }),
  ],
});

let sdkStarted = false;

if (!isTest) {
  try {
    sdk.start();
    sdkStarted = true;
    if (waitForEsmHooks) {
      await waitForEsmHooks();
    }
    // Warm logger module lazily without affecting startup instrumentation order
    setImmediate(() => {
      getLoggerModule()
        .then(({ logger }) => {
          logger.info(
            {
              telemetry: 'opentelemetry',
              serviceName,
              environment: env,
              exporter: exporterMode,
              metrics: metricMode,
              traceSampleRate,
              ...(otlpEndpoint ? { otlpEndpoint } : {}),
            },
            `[OTel] SDK started (service="${serviceName}", traces="${exporterMode}", metrics="${metricMode}", sampleRate=${traceSampleRate})`
          );
        })
        .catch(() => {});
    });
  } catch (err) {
    process.stderr.write(`[OTel] SDK start failed: ${err?.message}\n`);
  }
}

const shutdownOtel = () => {
  if (!sdkStarted) return;
  sdkStarted = false;
  sdk.shutdown().catch(() => {});
};

process.on('SIGTERM', shutdownOtel);
process.on('SIGINT', shutdownOtel);

export { sdk, exporterMode, metricMode, prometheusExporter, PinoSpanExporter, PinoMetricExporter };
