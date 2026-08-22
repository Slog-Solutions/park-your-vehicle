// backend/instrumentation/perfLogger.js
//
// A separate, dedicated pino logger for the profiling layer only. This does
// NOT replace backend/utils/logger.js (which the rest of the app already
// uses and which this change does not touch) — it exists so
// request/query/slow-query telemetry gets structured, fast JSON logging
// (pino) instead of hand-rolled console.log formatting, without touching any
// existing call site.

import pino from 'pino';
import { PERF_CONFIG } from './config.js';

const transport = PERF_CONFIG.nodeEnv !== 'production'
  ? {
      target: 'pino-pretty',
      options: {
        colorize: true,
        translateTime: 'HH:MM:ss.l',
        ignore: 'pid,hostname',
      },
    }
  : undefined;

export const perfLogger = pino({
  name: 'perf',
  level: process.env.PERF_LOG_LEVEL || (PERF_CONFIG.enabled ? 'debug' : 'silent'),
  transport,
});

export default perfLogger;
