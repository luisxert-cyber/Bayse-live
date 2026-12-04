import { defineConfig, devices } from '@playwright/test';
import { CHOSE_ENGLISH } from '../../playwright.config';

export default defineConfig({
  testDir: '.',
  workers: 1,
  // Start as a visitor who has already chosen English (see the main config).
  use: { baseURL: process.env.E2E_BASE_URL, ...devices['Desktop Chrome'], storageState: CHOSE_ENGLISH },
});
