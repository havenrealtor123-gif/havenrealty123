import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests',
  timeout: 45_000,
  workers: 1,
  use: {
    baseURL: 'http://127.0.0.1:39172',
    channel: process.env.HAVEN_BROWSER || undefined,
    viewport: { width: 1440, height: 900 },
  },
  webServer: [
    { command: 'npm run start -- --hostname 127.0.0.1 --port 39172', url: 'http://127.0.0.1:39172/login.html', timeout: 45_000 },
    { command: 'node tests/reference-server.mjs', url: 'http://127.0.0.1:39173/login.html', timeout: 15_000 },
  ],
});
