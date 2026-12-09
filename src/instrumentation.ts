import * as Sentry from "@sentry/nextjs";

// Loads the Sentry config matching the current server runtime.
export const register = async () => {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    await import("../sentry.server.config");
  }

  if (process.env.NEXT_RUNTIME === "edge") {
    await import("../sentry.edge.config");
  }
};

// Reports all unhandled server-side request errors to Sentry.
export const onRequestError = Sentry.captureRequestError;
