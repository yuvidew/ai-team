import * as Sentry from "@sentry/nextjs";

// Node.js server runtime Sentry init (server components, actions, route handlers).
Sentry.init({
  dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
  tracesSampleRate: process.env.NODE_ENV === "development" ? 1.0 : 0.1,

  // Attaches local variable values to stack frames for easier debugging.
  includeLocalVariables: true,

  // Sentry.logger.* is on by default in SDK v11; also forward warn/error console output as structured logs.
  integrations: [Sentry.consoleLoggingIntegration({ levels: ["warn", "error"] })],
});
