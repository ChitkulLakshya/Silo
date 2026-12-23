import { existsSync } from 'node:fs';
import { defineConfig, devices } from '@playwright/test';

// Some machines come with a browser; otherwise `npx playwright install chromium` provides one.
const preinstalled = '/opt/pw-browsers/chromium';
const phone = {
  ...devices['Pixel 7'],
  launchOptions: existsSync(preinstalled) ? { executablePath: preinstalled } : {},
};

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: { baseURL: 'http://localhost:4173/Silo/', trace: 'retain-on-failure', actionTimeout: 8000 },
  projects: [
    { name: 'light', use: { ...phone, colorScheme: 'light' } },
    { name: 'dark', use: { ...phone, colorScheme: 'dark' }, testMatch: 'accessibility.spec.ts' },
  ],
  webServer: { command: 'node e2e/server.mjs', url: 'http://localhost:4173/Silo/', reuseExistingServer: !process.env.CI },
});
