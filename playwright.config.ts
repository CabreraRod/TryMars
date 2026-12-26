import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { defineConfig, devices } from '@playwright/test';

/** PW_PORT moves the test server when another project already uses this port (a running server is reused, whoever's it is). */
const PORT = Number(process.env.PW_PORT ?? 5199);
const CI = !!process.env.CI;

/**
 * Browser channel: an installed Chrome, so no Playwright browser download is needed.
 * GitHub's ubuntu runners ship Chrome. Override with PW_CHANNEL (e.g. `msedge`, or
 * `chromium` after `npx playwright install chromium`). On a Windows machine without
 * Chrome, Edge (always installed) is used instead.
 */
function browserChannel(): string {
  if (process.env.PW_CHANNEL) return process.env.PW_CHANNEL;
  if (process.platform === 'win32') {
    const roots = [process.env.PROGRAMFILES, process.env['PROGRAMFILES(X86)'], process.env.LOCALAPPDATA];
    const hasChrome = roots.some((r) => r && existsSync(join(r, 'Google', 'Chrome', 'Application', 'chrome.exe')));
    if (!hasChrome) return 'msedge';
  }
  return 'chrome';
}
const channel = browserChannel();

/**
 * The map needs WebGL 2. CI runners have no GPU, so Chrome must be allowed to render in
 * software (the game then picks its light quality level). PW_SOFTWARE_GL=1 does the same locally.
 */
const launchOptions = { args: CI || process.env.PW_SOFTWARE_GL ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : [] };

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: CI,
  retries: CI ? 1 : 0,
  workers: CI ? 2 : undefined,
  timeout: CI ? 60_000 : 30_000, // software rendering is slow
  expect: { timeout: 5_000 },
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    launchOptions,
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], channel, viewport: { width: 1440, height: 900 } } },
    // Phone-sized viewport in the same desktop browser engine (mouse input; the game has no touch controls).
    { name: 'narrow', use: { ...devices['Desktop Chrome'], channel, viewport: { width: 390, height: 844 } } },
  ],
  webServer: {
    // --bypass-lock: Vite refuses a second dev server for the same project, and a developer
    // usually has `npm run dev` open while running the suite.
    command: `npm run dev -- --port ${PORT} --strictPort --bypass-lock`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !CI,
    timeout: 60_000,
  },
});
