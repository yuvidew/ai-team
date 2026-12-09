import * as Sentry from "@sentry/node";
import { tasks } from "@trigger.dev/sdk";

// Sentry for Trigger.dev runs. Loaded automatically before any task executes (this file lives in the trigger dir).
Sentry.init({
  dsn: process.env.SENTRY_DSN,
  // Default integrations are off: the worker is not a web server, so only errors we report explicitly are sent.
  defaultIntegrations: false,
  // Sentry.logger.* is on by default in SDK v11; logs are flushed with the run (see onWait / onSuccess / onFailure below).
  environment: process.env.NODE_ENV === "production" ? "production" : "development",
});

// Reports every run that fails for good (after all retries). Tags make issues filterable by task and run.
tasks.onFailure(async ({ ctx, error, payload }) => {
  Sentry.withScope((scope) => {
    scope.setTags({
      "trigger.task": ctx.task.id,
      "trigger.run_id": ctx.run.id,
      "trigger.attempt": String(ctx.attempt.number),
    });
    scope.setContext("trigger", { run: ctx.run, task: ctx.task, payload });
    Sentry.captureException(error);
  });
  // The process can be frozen or exit right after a failed run, so push the event out now.
  await Sentry.flush(5000);
});

// Logs buffer in memory, so push them out when a run finishes successfully too.
tasks.onSuccess(async () => {
  await Sentry.flush(5000);
});

// A waiting run is checkpointed and its process frozen; flush so nothing buffered is lost.
tasks.onWait(async () => {
  await Sentry.flush(5000);
});
