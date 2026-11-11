// frontend/playwright.config.ts
import { defineConfig } from '@playwright/test';
import fs from 'fs';
import path from 'path';

// Use D:\temp only when it exists and is actually writable
if (fs.existsSync('D:\\temp')) {
  try {
    const probe = path.join('D:\\temp', `.pw_probe_${process.pid}`);
    fs.mkdirSync(probe);
    fs.rmSync(probe, { recursive: true, force: true });
    process.env.TEMP = 'D:\\temp';
    process.env.TMP = 'D:\\temp';
  } catch {
    // Keep default OS temp directory when D:\temp is not writable
  }
}

export default defineConfig({
  testDir: './e2e',
  timeout: 60000,
  fullyParallel: true,
  retries: 0,
  workers: process.env.CI ? 4 : 4,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: 'http://127.0.0.1:5173',
    ...(process.env.CI ? {} : { channel: 'chrome' }), // Use Chrome locally; Playwright chromium in CI
    headless: true,
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
    launchOptions: {
      args: ['--disable-dev-shm-usage', '--no-sandbox'],
    },
  },
  webServer: {
    command: process.env.CI
      ? 'npm run build && npx vite preview --host 127.0.0.1 --port 5173 --strictPort'
      : 'npx vite --host 127.0.0.1 --port 5173',
    url: 'http://127.0.0.1:5173',
    reuseExistingServer: !process.env.CI,
    stdout: 'pipe',
    stderr: 'pipe',
    timeout: 120000,
  },
});
