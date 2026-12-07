import { defineConfig } from "@trigger.dev/sdk";

// Trigger.dev project config: links this repo to the "ai-team" project and points at the tasks folder.
export default defineConfig({
  project: "proj_kwtnquuwebjdhpjfzttu",
  runtime: "node",
  logLevel: "log",
  // Default cap (seconds) for every task run; tasks can override it.
  maxDuration: 300,
  retries: {
    enabledInDev: true,
    default: {
      maxAttempts: 3,
      minTimeoutInMs: 1000,
      maxTimeoutInMs: 10000,
      factor: 2,
      randomize: true,
    },
  },
  dirs: ["./src/trigger"],
});
