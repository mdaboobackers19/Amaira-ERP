// playwright.config.js
// Run: npx playwright test
// Reports: playwright-report/index.html

import { defineConfig, devices } from '@playwright/test'

export default defineConfig({
  testDir:   './tests/playwright',
  fullyParallel: false,     // ERP has shared state — run sequentially per file
  forbidOnly: !!process.env.CI,
  retries:    process.env.CI ? 2 : 1,
  workers:    process.env.CI ? 2 : 1,
  timeout:    30_000,
  expect:     { timeout: 8_000 },

  reporter: [
    ['html',   { open: 'never', outputFolder: 'playwright-report' }],
    ['json',   { outputFile: 'playwright-report/results.json' }],
    ['line'],
  ],

  use: {
    baseURL:   'http://localhost:3000',
    trace:     'on-first-retry',
    screenshot:'only-on-failure',
    video:     'on-first-retry',
  },

  projects: [
    {
      name:  'chromium',
      use:   { ...devices['Desktop Chrome'] },
    },
    // Uncomment to add more browsers:
    // { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
    // { name: 'mobile-chrome', use: { ...devices['Pixel 5'] } },
  ],

  // Start the dev server automatically if not running
  // webServer: {
  //   command: 'npm run dev',
  //   url:     'http://localhost:3000',
  //   reuseExistingServer: !process.env.CI,
  // },
})
