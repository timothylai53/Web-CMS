// Browser tests (e2e/): a real Chromium clicks through the app against the real API and database.
// `npm run test:e2e` starts the API and the Vite dev server if they aren't running already. The API
// needs MongoDB and the seed loaded (`cd backend && npm run seed`), like the API tests.
import { defineConfig, devices } from '@playwright/test'

const APP = process.env.E2E_BASE_URL || 'http://localhost:5173'

export default defineConfig({
  testDir: 'e2e',
  timeout: 90_000,
  expect: { timeout: 10_000 },
  // One at a time: the tests share one database
  workers: 1,
  fullyParallel: false,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: APP,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure'
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: [
    {
      command: 'npm start',
      cwd: 'backend',
      url: 'http://localhost:5000/api/health',
      reuseExistingServer: true,
      timeout: 60_000
    },
    {
      command: 'npm run dev -- --port 5173 --strictPort',
      url: APP,
      reuseExistingServer: true,
      timeout: 60_000
    }
  ]
})
