import * as Sentry from "@sentry/nextjs";

// Edge runtime Sentry init (proxy/middleware and edge routes).
Sentry.init({
  dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
  tracesSampleRate: process.env.NODE_ENV === "development" ? 1.0 : 0.1,

  // Sentry.logger.* is on by default in SDK v11 (no enableLogs flag needed).
});
