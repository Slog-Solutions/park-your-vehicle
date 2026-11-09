// frontend/playwright.config.ts
import { defineConfig } from '@playwright/test';
import fs from 'fs';
import path from 'path';

// If D: drive temp exists, route temp/cache there to prevent ENOSPC on low disk space C: drives
if (fs.existsSync('D:\\temp')) {
  process.env.TEMP = 'D:\\temp';
  process.env.TMP = 'D:\\temp';
}

export default defineConfig({
  testDir: './e2e',
  timeout: 60000,
  fullyParallel: false,
  retries: 0,
  workers: 1,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: 'http://localhost:5173',
    channel: 'chrome', // Uses pre-installed Google Chrome natively
    headless: true,
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
    launchOptions: {
      args: ['--disable-dev-shm-usage', '--no-sandbox'],
    },
  },
  webServer: {
    command: 'npm run dev:frontend',
    url: 'http://localhost:5173',
    reuseExistingServer: true,
    timeout: 60000,
  },
});
