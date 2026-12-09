import * as Sentry from "@sentry/nextjs";

// Browser-side Sentry init: errors, tracing, logs and session replay.
Sentry.init({
  dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,

  // 100% of traces in dev, 10% in production.
  tracesSampleRate: process.env.NODE_ENV === "development" ? 1.0 : 0.1,

  // Replay 10% of sessions, and 100% of sessions that hit an error.
  replaysSessionSampleRate: 0.1,
  replaysOnErrorSampleRate: 1.0,

  // Sentry.logger.* is on by default in SDK v11; the console integration also forwards warn/error as logs.
  integrations: [Sentry.replayIntegration(), Sentry.consoleLoggingIntegration({ levels: ["warn", "error"] })],
});

// Instruments App Router navigations as client-side transactions.
export const onRouterTransitionStart = Sentry.captureRouterTransitionStart;
