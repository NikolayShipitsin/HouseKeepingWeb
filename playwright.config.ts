import { defineConfig, devices } from '@playwright/test'

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  workers: 2,
  use: {
    ...devices['Pixel 7'],
    channel: 'chrome', // установленный Chrome, отдельно скачивать браузер не нужно
    baseURL: 'http://localhost:4173',
    locale: 'ru-RU',
    timezoneId: 'Asia/Tbilisi',
    trace: 'retain-on-failure',
  },
  webServer: {
    command: 'npx vite build && npx vite preview --port 4173 --strictPort',
    url: 'http://localhost:4173',
  },
})
