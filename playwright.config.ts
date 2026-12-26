import { defineConfig, devices } from '@playwright/test';

const PORT = Number(process.env['TLS_E2E_PORT'] ?? 5199);

// Sandboxed dev environments ship a pre-installed Chromium that may not
// match this Playwright version's expected build; point at it explicitly
// via env instead of downloading. CI installs the matching browser and
// leaves this unset.
const chromiumExecutable = process.env['PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH'];

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 60_000,
  fullyParallel: false,
  // Movement tests assert physics timing; parallel browsers on software
  // rendering (SwiftShader) contend for CPU and skew frame pacing.
  workers: 1,
  // One retry everywhere: physics-timing assertions on SwiftShader are
  // sensitive to host load, and a genuine regression still fails twice.
  retries: 1,
  reporter: process.env['CI'] ? 'list' : [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    trace: 'retain-on-failure',
  },
  projects: [
    {
      name: 'foundation',
      testMatch: /tests\/e2e\/(movement|interaction|access|facility|hands)\.spec\.ts/,
      use: {
        ...devices['Desktop Chrome'],
        launchOptions: {
          args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
          ...(chromiumExecutable !== undefined && { executablePath: chromiumExecutable }),
        },
      },
    },
    {
      name: 'power',
      testMatch: /tests\/e2e\/power\.spec\.ts/,
      use: {
        ...devices['Desktop Chrome'],
        launchOptions: {
          args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
          ...(chromiumExecutable !== undefined && { executablePath: chromiumExecutable }),
        },
      },
    },
    {
      name: 'signal',
      testMatch: /tests\/e2e\/signal\.spec\.ts/,
      use: {
        ...devices['Desktop Chrome'],
        launchOptions: {
          args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
          ...(chromiumExecutable !== undefined && { executablePath: chromiumExecutable }),
        },
      },
    },
    {
      name: 'antenna',
      testMatch: /tests\/e2e\/antenna\.spec\.ts/,
      use: {
        ...devices['Desktop Chrome'],
        launchOptions: {
          args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
          ...(chromiumExecutable !== undefined && { executablePath: chromiumExecutable }),
        },
      },
    },
    {
      name: 'threat',
      testMatch: /tests\/e2e\/threat\.spec\.ts/,
      use: {
        ...devices['Desktop Chrome'],
        launchOptions: {
          args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
          ...(chromiumExecutable !== undefined && { executablePath: chromiumExecutable }),
        },
      },
    },
    {
      name: 'full-playthrough',
      testMatch: /tests\/e2e\/playthrough\.spec\.ts/,
      use: {
        ...devices['Desktop Chrome'],
        launchOptions: {
          args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
          ...(chromiumExecutable !== undefined && { executablePath: chromiumExecutable }),
        },
      },
    },
    {
      name: 'endings',
      testMatch: /tests\/e2e\/endings\.spec\.ts/,
      use: {
        ...devices['Desktop Chrome'],
        launchOptions: {
          args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
          ...(chromiumExecutable !== undefined && { executablePath: chromiumExecutable }),
        },
      },
    },
    {
      name: 'recovery',
      testMatch: /tests\/e2e\/recovery\.spec\.ts/,
      use: {
        ...devices['Desktop Chrome'],
        launchOptions: {
          args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
          ...(chromiumExecutable !== undefined && { executablePath: chromiumExecutable }),
        },
      },
    },
    {
      // Phones: an iPhone's screen, touch and browser name, drawn by Chromium.
      name: 'touch',
      testMatch: /tests\/e2e\/touch\.spec\.ts/,
      use: {
        ...devices['Desktop Chrome'],
        launchOptions: {
          args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
          ...(chromiumExecutable !== undefined && { executablePath: chromiumExecutable }),
        },
      },
    },
    {
      name: 'production-smoke',
      testMatch: /tests\/e2e\/smoke\.spec\.ts/,
      use: {
        ...devices['Desktop Chrome'],
        launchOptions: {
          args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
          ...(chromiumExecutable !== undefined && { executablePath: chromiumExecutable }),
        },
      },
    },
  ],
  webServer: {
    command: `pnpm dev --port ${PORT} --strictPort --host 127.0.0.1`,
    url: `http://127.0.0.1:${PORT}`,
    reuseExistingServer: !process.env['CI'],
    timeout: 60_000,
  },
});
