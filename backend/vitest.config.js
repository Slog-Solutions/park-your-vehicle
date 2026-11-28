// backend/vitest.config.js
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    globalSetup: ['./tests/globalSetup.js'],
    setupFiles: ['./tests/setup.js'],
    testTimeout: 45000,
    hookTimeout: 45000,
    fileParallelism: true, // Workers use isolated per-worker DBs on the shared MongoMemoryServer
    maxWorkers: process.env.CI ? 4 : 4,
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json-summary', 'lcov', 'html'],
      exclude: [
        'node_modules/**',
        'tests/**',
        'scripts/**',
        'scratch/**',
        '**/*.config.js',
      ],
    },
  },
});
