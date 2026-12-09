import { esbuildPlugin } from "@trigger.dev/build/extensions";
import { defineConfig } from "@trigger.dev/sdk";
import { sentryEsbuildPlugin } from "@sentry/esbuild-plugin";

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
  build: {
    extensions: [
      // Uploads source maps to Sentry on every deploy so task stack traces show original code.
      // Needs SENTRY_AUTH_TOKEN in the environment that runs `trigger deploy`.
      esbuildPlugin(
        sentryEsbuildPlugin({
          org: "yd00102",
          project: "ai-teams-web",
          authToken: process.env.SENTRY_AUTH_TOKEN,
        }),
        { placement: "last", target: "deploy" },
      ),
    ],
  },
});
