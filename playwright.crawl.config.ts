import { defineConfig } from '@playwright/test'
import base from './playwright.config'

// The site crawler (tests/e2e/crawl.spec.ts, docs/TEST_PLAN.md phase 2).
// Separate from `npm run test:e2e` because it takes minutes, not seconds.
export default defineConfig({
  ...base,
  testIgnore: [],
  testMatch: '**/crawl.spec.ts',
  reporter: [['list'], ['html', { open: 'never', outputFolder: 'playwright-report/crawl' }]],
  workers: 3,
})
