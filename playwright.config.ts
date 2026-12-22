import { defineConfig } from "@playwright/test";

const port = 3312;
export default defineConfig({
  testDir: "e2e",
  // Each test runs a whole shop and its copies, so they share the machine politely.
  fullyParallel: true,
  workers: 2,
  timeout: 150_000,
  expect: { timeout: 90_000 },
  use: { baseURL: process.env.E2E_URL ?? `http://localhost:${port}`, viewport: { width: 1440, height: 900 }, screenshot: "only-on-failure" },
  webServer: process.env.E2E_URL ? undefined : { command: `npx next start -p ${port}`, url: `http://localhost:${port}`, reuseExistingServer: true },
});
