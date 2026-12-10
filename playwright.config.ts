import fs from 'node:fs';
import { defineConfig } from '@playwright/test';

const containerChromiumPath =
  '/ms-playwright/chrome-headless-shell-linux64/chrome-headless-shell';

export default defineConfig({
  testDir: './tests',
  testMatch: '**/*.spec.ts',
  timeout: 30000,
  use: {
    baseURL: 'http://127.0.0.1:3000',
    headless: true,
    launchOptions: fs.existsSync(containerChromiumPath)
      ? { executablePath: containerChromiumPath }
      : undefined,
  },
  webServer: {
    command: 'npm run dev',
    url: 'http://127.0.0.1:3000',
    reuseExistingServer: !process.env.CI,
    timeout: 10000,
  },
});
