// backend/index.js
// ------------------------------
import os from 'os';

// Dynamically allocate 50% of available server CPU threads for native crypto/bcrypt libuv threadpool
if (!process.env.UV_THREADPOOL_SIZE) {
  const totalCores = os.availableParallelism ? os.availableParallelism() : os.cpus().length;
  const targetThreadPool = Math.max(2, Math.floor(totalCores * 0.5));
  process.env.UV_THREADPOOL_SIZE = String(targetThreadPool);
  console.log(`⚡ [Bootstrap] Server Cores: ${totalCores} | Libuv Threadpool (50% CPU): ${targetThreadPool} threads`);
}

// Entry bootstrap: load .env and register OpenTelemetry ESM hooks BEFORE
// importing server.js so express, mongoose, mongodb, and ioredis are always
// instrumented even when launched without `--import ./instrumentation.js`.
import './config/loadEnv.js';
import './instrumentation.js';

const { isAllowedOrigin } = await import('./server.js');
export { isAllowedOrigin };
