import { defineConfig, devices } from '@playwright/test';

const baseURL = process.env.E2E_BASE_URL ?? 'http://localhost:3000';
// The tests start as a visitor who has already chosen English, so the "choose your language" first screen
// does not sit over the page. The tests of that screen itself start without the cookie.
export const CHOSE_ENGLISH = { cookies: [{ name: 'bayse_lang', value: 'en', domain: new URL(baseURL).hostname, path: '/', expires: -1, httpOnly: false, secure: false, sameSite: 'Lax' as const }], origins: [] };

export default defineConfig({
  testDir: 'tests/e2e',
  use: { baseURL, storageState: CHOSE_ENGLISH },
  projects: [
    { name: 'iphone', use: { ...devices['iPhone 14'], browserName: 'chromium' } },
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
  ],
});
