import { defineConfig, devices } from '@playwright/test'

// Runs the same E2E suite against the deployed stack instead of local servers:
//   LIVE_APP_URL=https://<web>.onrender.com \
//   E2E_API_URL=https://<api>.onrender.com/api/v1 \
//   E2E_JWT_SECRET=<the API's JWT_SECRET> \
//   npm run test:e2e:live
// The live bundle's VITE_AUTH_TOKEN must belong to user-456 (SIGNED_IN_USER), and
// the live database must hold the seed resources. Every test cancels what it books.
const REQUIRED = ['LIVE_APP_URL', 'E2E_API_URL', 'E2E_JWT_SECRET'] as const
const missing = REQUIRED.filter((name) => !process.env[name])
if (missing.length > 0) {
  throw new Error(`Set ${missing.join(', ')} to run the live E2E suite.`)
}

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  workers: 1,
  retries: 1,
  // A free Render API sleeps when idle; its first request can take about a minute.
  timeout: 120_000,
  expect: { timeout: 20_000 },
  reporter: [
    ['list'],
    ['html', { open: 'never', outputFolder: 'playwright-report-live' }],
  ],
  outputDir: 'test-results-live',
  use: {
    baseURL: process.env['LIVE_APP_URL'],
    trace: 'retain-on-failure',
    screenshot: 'on',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
})
