// Shared (client + server + worker) usage limits and display helpers. No imports, so any runtime can load it.

// Per-billing-period allowances on the Pro plan.
// Sized against provider costs: Daytona ~$0.067 per sandbox-hour (1 vCPU / 1 GB) and Claude Sonnet-class
// models at roughly $2 in / $10 out per million tokens, so a fully used Pro plan stays well under its price.
export const USAGE_LIMITS = {
  // Input + output model tokens per period
  aiTokens: 2_000_000,
  // Seconds of sandbox runtime per period (20 hours)
  sandboxSeconds: 20 * 60 * 60,
  // Sandboxes (one per bot) that can exist at the same time; not period-based
  sandboxes: 5,
} as const;

// Idle minutes before Daytona stops a sandbox. Short, so a forgotten sandbox stops billing quickly.
export const SANDBOX_AUTO_STOP_MINUTES = 5;

// Charged on top of tool time whenever a stopped sandbox is woken: it keeps running until auto-stop.
export const SANDBOX_WAKE_SECONDS = SANDBOX_AUTO_STOP_MINUTES * 60;

// Charged each time the live desktop is opened (the viewer keeps the sandbox busy for a while).
export const DESKTOP_SESSION_SECONDS = 5 * 60;

// Slug of the Clerk plan that unlocks the app and carries these limits.
export const PAID_PLAN_SLUG = "pro";

// Formats a token count compactly ("1.2M", "340K").
export const formatTokens = (n: number) => {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(n >= 10_000_000 ? 0 : 2).replace(/\.?0+$/, "")}M`;
  if (n >= 1_000) return `${Math.round(n / 1_000)}K`;
  return String(n);
};

// Formats seconds as hours and minutes ("3h 20m", "45m", "0m").
export const formatDuration = (seconds: number) => {
  const totalMinutes = Math.floor(seconds / 60);
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
};
