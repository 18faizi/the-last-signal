import { defineConfig, devices } from '@playwright/test';

/** Smoke test of the real production bundle, built and served as it would ship. */
const PORT = Number(process.env['TLS_PREVIEW_PORT'] ?? 5198);
const chromiumExecutable = process.env['PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH'];

export default defineConfig({
  testDir: 'tests/production',
  outputDir: 'test-results/production',
  timeout: 60_000,
  workers: 1,
  retries: 1,
  reporter: 'list',
  use: {
    ...devices['Desktop Chrome'],
    baseURL: `http://127.0.0.1:${PORT}`,
    trace: 'retain-on-failure',
    launchOptions: {
      args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
      ...(chromiumExecutable !== undefined && { executablePath: chromiumExecutable }),
    },
  },
  webServer: {
    command: `pnpm build && pnpm preview --port ${PORT} --strictPort --host 127.0.0.1`,
    url: `http://127.0.0.1:${PORT}`,
    reuseExistingServer: false,
    timeout: 180_000,
  },
});
