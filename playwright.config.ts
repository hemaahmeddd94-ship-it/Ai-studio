import { loadEnvConfig } from "@next/env";
import { defineConfig } from "@playwright/test";
import { tmpdir } from "node:os";
import { join } from "node:path";

loadEnvConfig(process.cwd());
process.env.E2E_VERIFICATION_FILE = join(
  tmpdir(),
  `ai-studio-signal-garden-verification-${process.pid}`,
);

export default defineConfig({
  testDir: "./e2e",
  outputDir: "./test-results/e2e",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: "list",
  use: {
    baseURL: "http://localhost:3000",
    viewport: { width: 1440, height: 1000 },
    video: "on",
    trace: "off",
  },
  webServer: {
    command: "node scripts/e2e/start-server.mjs",
    url: "http://localhost:3000",
    timeout: 180_000,
    reuseExistingServer: false,
  },
});
