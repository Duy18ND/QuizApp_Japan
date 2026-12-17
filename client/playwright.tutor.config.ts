import { defineConfig, devices } from '@playwright/test';

const PORT = 5198;
const DIST = 'e2e-tutor/.dist';

export default defineConfig({
  testDir: 'e2e-tutor',
  timeout: 60_000,
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never', outputFolder: 'playwright-report-tutor' }]] : 'list',
  use: {
    baseURL: `http://127.0.0.1:${PORT}/QuizApp_Japan/`,
    trace: 'retain-on-failure',
    acceptDownloads: true,
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
  ],
  webServer: {
    // Build riêng với URL & anon key giả để kích hoạt nhánh code Supabase mà không chạm mạng thật
    command: `npx vite build --outDir ${DIST} --emptyOutDir && npx vite preview --outDir ${DIST} --port ${PORT} --strictPort --host 127.0.0.1`,
    url: `http://127.0.0.1:${PORT}/QuizApp_Japan/`,
    reuseExistingServer: !process.env.CI,
    timeout: 300_000,
    env: {
      VITE_SUPABASE_URL: 'http://127.0.0.1:54321',
      VITE_SUPABASE_ANON_KEY: 'mock-supabase-anon-key-for-tutor-e2e',
      VITE_VAPID_PUBLIC_KEY: '',
    },
  },
});
