
import { defineConfig, devices } from '@playwright/test';

const PORT = 3100;
const baseURL = `http://127.0.0.1:${PORT}`;

export default defineConfig({
  testDir: './tests',

  // Safe when tests create isolated users and vehicles.
  fullyParallel: true,

  // Retry once in CI to capture a trace on the first retry.
  retries: process.env['CI'] ? 1 : 0,

  use: {
    baseURL,
    trace: 'on-first-retry',
  },

  projects: [
    {
      name: 'api',
      testDir: './tests/api',
    },
    {
      name: 'chromium',
      testDir: './tests/e2e',
      use: {
        ...devices['Desktop Chrome'],
      },
    },
  ],

  webServer: {
    command: 'npm run start:test',
    url: baseURL,
    env: {
      PORT: String(PORT),
    },
    reuseExistingServer: !process.env['CI'],
    timeout: 30_000,
  },
});
