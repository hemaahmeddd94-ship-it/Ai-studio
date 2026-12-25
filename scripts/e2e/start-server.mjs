import nextEnv from "@next/env";
import { spawn } from "node:child_process";
import { existsSync, unlinkSync } from "node:fs";
import { resolve } from "node:path";

nextEnv.loadEnvConfig(process.cwd());

const verificationFile = process.env.E2E_VERIFICATION_FILE;
if (!verificationFile) {
  throw new Error("The private E2E verification file path is not configured.");
}
if (existsSync(verificationFile)) {
  unlinkSync(verificationFile);
}

const mockProvider = resolve("scripts/e2e/mock-google-fetch.mjs");
const nodeOptions = [
  process.env.NODE_OPTIONS,
  `--import=${mockProvider}`,
].filter(Boolean).join(" ");

const server = spawn(
  "npm",
  ["run", "dev", "--", "--hostname", "127.0.0.1", "--port", "3000"],
  {
    env: {
      ...process.env,
      BETTER_AUTH_URL: "http://localhost:3000",
      EMAIL_FROM: "",
      E2E_VERIFICATION_FILE: verificationFile,
      GEMINI_API_KEY: "local-e2e-mock-only",
      NODE_OPTIONS: nodeOptions,
      NEXT_TELEMETRY_DISABLED: "1",
      RESEND_API_KEY: "",
    },
    stdio: "inherit",
  },
);

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => server.kill(signal));
}

server.on("exit", (code, signal) => {
  if (verificationFile && existsSync(verificationFile)) {
    unlinkSync(verificationFile);
  }
  process.exit(signal ? 1 : (code ?? 1));
});
