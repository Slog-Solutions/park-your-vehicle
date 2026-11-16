// backend/index.js
// ------------------------------
// Entry bootstrap: load .env and register OpenTelemetry ESM hooks BEFORE
// importing server.js so express, mongoose, mongodb, and ioredis are always
// instrumented even when launched without `--import ./instrumentation.js`.
import 'dotenv/config';
import './instrumentation.js';

const { isAllowedOrigin } = await import('./server.js');
export { isAllowedOrigin };
