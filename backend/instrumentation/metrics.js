// backend/instrumentation/metrics.js
//
// Optional Prometheus-style metrics (prom-client) — the highest-rated tool
// from the user's own shortlist for "requests, latency, errors, Node
// metrics". This is additive to the custom collector (which remains the
// primary source for the debug endpoints / N+1 / slow-query detail); the
// value prom-client adds on top is a scrape-able time series if you ever
// point Grafana/Prometheus at DEV, and free default Node process metrics
// (GC pauses, heap, event loop utilization) that we didn't hand-roll.
//
// DEV-gated the same way as everything else (see config.js). Not started at
// all when disabled — collectDefaultMetrics is never called against a
// production process.

import client from 'prom-client';
import { PERF_CONFIG } from './config.js';

export const registry = new client.Registry();

let started = false;

export function startMetrics() {
  if (started || !PERF_CONFIG.metricsEnabled) return;
  started = true;

  client.collectDefaultMetrics({ register: registry, prefix: 'parkfinder_dev_' });

  registry.registerMetric(httpRequestDuration);
  registry.registerMetric(httpRequestsTotal);
  registry.registerMetric(mongoQueryDuration);
  registry.registerMetric(mongoQueriesTotal);
}

export const httpRequestDuration = new client.Histogram({
  name: 'parkfinder_dev_http_request_duration_ms',
  help: 'HTTP request duration in ms, by method/route/status',
  labelNames: ['method', 'route', 'status'],
  buckets: [5, 10, 25, 50, 100, 250, 500, 1000, 2500, 5000, 10000],
});

export const httpRequestsTotal = new client.Counter({
  name: 'parkfinder_dev_http_requests_total',
  help: 'Total HTTP requests, by method/route/status',
  labelNames: ['method', 'route', 'status'],
});

export const mongoQueryDuration = new client.Histogram({
  name: 'parkfinder_dev_mongo_query_duration_ms',
  help: 'MongoDB query duration in ms, by collection/operation',
  labelNames: ['collection', 'op'],
  buckets: [1, 5, 10, 25, 50, 100, 250, 500, 1000, 2500],
});

export const mongoQueriesTotal = new client.Counter({
  name: 'parkfinder_dev_mongo_queries_total',
  help: 'Total MongoDB queries, by collection/operation',
  labelNames: ['collection', 'op'],
});

export async function metricsHandler(req, res) {
  if (!PERF_CONFIG.metricsEnabled || PERF_CONFIG.isProduction) {
    return res.status(404).end();
  }
  res.setHeader('Content-Type', registry.contentType);
  res.end(await registry.metrics());
}
