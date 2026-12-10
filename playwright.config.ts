import { defineConfig, devices } from '@playwright/test';

/**
 * E2E tests run the real game in Chromium against `vite --mode e2e` (exposes window.__TLS__, skips the
 * splash, uses the simulated ad provider — never live ads). Rendering in CI is software (SwiftShader),
 * so timeouts are generous and the low graphics preset is used.
 */
export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 420_000,
  expect: { timeout: 30_000 },
  retries: 0,
  workers: 1,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: 'http://localhost:5174',
    viewport: { width: 1280, height: 720 },
    trace: 'off',
    launchOptions: { args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] },
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 720 } } },
  ],
  webServer: { command: 'npx vite --mode e2e --port 5174 --strictPort', url: 'http://localhost:5174', reuseExistingServer: true, timeout: 120_000 },
});
