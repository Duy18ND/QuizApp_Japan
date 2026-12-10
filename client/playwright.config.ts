import { defineConfig, devices } from '@playwright/test';

const PORT = 5199;
const DIST = 'e2e/.dist';

export default defineConfig({
  testDir: 'e2e',
  timeout: 60_000,
  retries: process.env.CI ? 1 : 0,
  // each worker runs a full browser on a production build; more than two starves small machines
  workers: 2,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: `http://127.0.0.1:${PORT}/QuizApp_Japan/`,
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'mobile', use: { ...devices['Pixel 7'] } },
  ],
  webServer: {
    // Built without a backend: empty values win over .env, so no test can reach a real database
    command: `npx vite build --outDir ${DIST} --emptyOutDir && npx vite preview --outDir ${DIST} --port ${PORT} --strictPort --host 127.0.0.1`,
    url: `http://127.0.0.1:${PORT}/QuizApp_Japan/`,
    reuseExistingServer: !process.env.CI,
    timeout: 300_000,
    env: { VITE_SUPABASE_URL: '', VITE_SUPABASE_ANON_KEY: '', VITE_VAPID_PUBLIC_KEY: '' },
  },
});
