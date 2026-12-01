import { defineConfig, devices } from '@playwright/test'

const CLIENT_URL = 'http://localhost:5173'
const API_HEALTH_URL = 'http://localhost:3000/api/v1/health'

// Both servers are booted fresh for every run (never reused): the API runs against
// a seeded in-memory MongoDB, so no test can see a developer's local data.
export default defineConfig({
  testDir: './e2e',
  // The scenarios share one database, so they run one at a time.
  fullyParallel: false,
  workers: 1,
  forbidOnly: Boolean(process.env['CI']),
  retries: process.env['CI'] ? 2 : 0,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: CLIENT_URL,
    trace: 'on-first-retry',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: [
    {
      name: 'API',
      command: 'npm run e2e:server -w campushub-backend',
      url: API_HEALTH_URL,
      reuseExistingServer: false,
      // The first run downloads a MongoDB binary for mongodb-memory-server.
      timeout: 180_000,
      stdout: 'pipe',
    },
    {
      name: 'Client',
      command: 'npm run dev -w client -- --strictPort',
      url: CLIENT_URL,
      reuseExistingServer: false,
      timeout: 60_000,
    },
  ],
})
