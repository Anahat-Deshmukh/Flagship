import { defineConfig, devices } from '@playwright/test'

export default defineConfig({
  testDir: './e2e',
  forbidOnly: Boolean(process.env.CI),
  workers: 1,
  reporter: 'list',
  timeout: 45000,
  use: {
    baseURL: process.env.CLIENT_URL,
    launchOptions: { executablePath: process.env.CHROME_BIN },
    trace: 'off',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
})
