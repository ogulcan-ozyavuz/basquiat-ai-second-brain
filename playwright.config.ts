import { defineConfig, devices } from '@playwright/test';

// Web mode (PRODUCT §11.8): Vite only, in-memory WebDb seeded per page load, capture panel in-page.
export default defineConfig({
  testDir: 'e2e',
  forbidOnly: !!process.env.CI,
  retries: 0,
  reporter: process.env.CI ? 'line' : 'list',
  use: {
    baseURL: 'http://127.0.0.1:1452',
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1360, height: 860 } } }],
  webServer: {
    command: 'pnpm vite --mode web --port 1452 --strictPort --bypass-lock',
    url: 'http://127.0.0.1:1452',
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },
});
