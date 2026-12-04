// Browser tests for the static site + the payments Worker (real code, mocked Razorpay). See tests/README.md.
const { defineConfig } = require('@playwright/test');

const SITE = 'http://localhost:4173';
module.exports = defineConfig({
  testDir: './tests/e2e',
  timeout: 45000,
  expect: { timeout: 8000 },
  fullyParallel: false,
  workers: 1,                       // tests share one mock payments server (reset before every test)
  retries: 0,
  reporter: [['list'], ['json', { outputFile: 'test-results/results.json' }]],
  use: { baseURL: SITE, viewport: { width: 390, height: 844 }, trace: 'retain-on-failure', screenshot: 'only-on-failure' },
  webServer: [
    { command: 'node tests/support/static-server.mjs', url: SITE + '/index.html', reuseExistingServer: !process.env.CI },
    { command: 'node tests/support/payments-mock-server.mjs', url: 'http://localhost:4787/api/health', reuseExistingServer: !process.env.CI, env: { SITE_ORIGIN: SITE } }
  ]
});
