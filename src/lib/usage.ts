import { createClerkClient } from "@clerk/backend";
import * as Sentry from "@sentry/node";
import { and, count, eq, gte, lt, sql } from "drizzle-orm";

import { db } from "@/db";
import { billingPeriods, bots, usageEvents } from "@/db/schema";
import { PAID_PLAN_SLUG, USAGE_LIMITS } from "@/lib/usage-limits";

// No "server-only" import on purpose: the Trigger.dev worker imports this file too.

type UsageKind = "ai_tokens" | "sandbox_seconds";

// A monthly usage window: usage counts from `start` until `end`, then the counters start over.
export type UsageWindow = { start: Date; end: Date };

// Adds whole months in UTC, clamping the day so Jan 31 + 1 month is Feb 28/29 instead of March.
const addMonths = (date: Date, months: number) => {
  const d = new Date(date);
  const day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + months);
  const lastDay = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, lastDay));
  return d;
};

// Monthly window containing `now`, anchored to the subscription's period start.
// Annual subscriptions still get their allowance renewed every month.
export const getUsageWindow = (anchor: Date, now = new Date()): UsageWindow => {
  let months = (now.getUTCFullYear() - anchor.getUTCFullYear()) * 12 + (now.getUTCMonth() - anchor.getUTCMonth());
  if (months < 0) months = 0;
  let start = addMonths(anchor, months);
  // The anchor day may not have happened yet this month.
  if (start > now) {
    months -= 1;
    start = addMonths(anchor, Math.max(months, 0));
  }
  return { start, end: addMonths(anchor, Math.max(months, 0) + 1) };
};

// Reads the user's active paid subscription period from Clerk; null when they are on the free plan
// or Clerk can't be reached (no secret key in this runtime, network error).
const fetchPeriodFromClerk = async (userId: string) => {
  const secretKey = process.env.CLERK_SECRET_KEY;
  if (!secretKey) {
    Sentry.logger.warn("Clerk billing lookup skipped: CLERK_SECRET_KEY missing", { userId });
    return undefined;
  }
  try {
    const clerk = createClerkClient({ secretKey });
    const subscription = await clerk.billing.getUserBillingSubscription(userId);
    const item = subscription.subscriptionItems.find(
      (i) => i.plan?.slug === PAID_PLAN_SLUG && (i.status === "active" || i.status === "past_due") && i.periodEnd,
    );
    if (!item || !item.periodEnd) {
      Sentry.logger.info("No active paid subscription in Clerk", { userId });
      return null;
    }
    return { periodStart: new Date(item.periodStart), periodEnd: new Date(item.periodEnd) };
  } catch (error) {
    Sentry.logger.error("Clerk billing lookup failed", {
      userId,
      reason: error instanceof Error ? error.message : String(error),
    });
    return undefined;
  }
};

export type BillingPeriod = { periodStart: Date; periodEnd: Date };

// Finds the user's paid subscription period, or null when they have none.
// Uses the DB copy while it is still current; otherwise asks Clerk and refreshes the copy.
// `force` skips the copy (the usage page wants the freshest data).
export const getBillingPeriod = async (userId: string, force = false): Promise<BillingPeriod | null> => {
  const cached = await db.query.billingPeriods.findFirst({ where: eq(billingPeriods.userId, userId) });
  const now = new Date();
  if (cached && cached.periodEnd > now && !force) {
    return { periodStart: cached.periodStart, periodEnd: cached.periodEnd };
  }

  const fresh = await fetchPeriodFromClerk(userId);
  if (fresh) {
    await db
      .insert(billingPeriods)
      .values({ userId, ...fresh })
      .onConflictDoUpdate({ target: billingPeriods.userId, set: { ...fresh, updatedAt: now } });
    Sentry.logger.debug("Billing period refreshed from Clerk", { userId, forced: force });
    return fresh;
  }
  // Clerk says there is no paid plan: drop the stale copy so the worker stops treating them as paid.
  if (fresh === null) {
    await db.delete(billingPeriods).where(eq(billingPeriods.userId, userId));
    Sentry.logger.info("Stale billing period dropped: user is no longer on the paid plan", { userId });
    return null;
  }
  // Clerk unreachable: keep going on the stale copy rather than locking out a paying user.
  Sentry.logger.warn("Using stale billing period: Clerk unreachable", { userId, hasCached: Boolean(cached) });
  return cached ? { periodStart: cached.periodStart, periodEnd: cached.periodEnd } : null;
};

// Appends one ledger row. Zero or negative amounts are ignored.
export const recordUsage = async (entry: {
  userId: string;
  kind: UsageKind;
  amount: number;
  botId?: string | null;
  chatId?: string | null;
}) => {
  const amount = Math.round(entry.amount);
  if (amount <= 0) return;
  await db.insert(usageEvents).values({ ...entry, amount });
  Sentry.logger.info("Usage recorded", {
    userId: entry.userId,
    kind: entry.kind,
    amount,
    botId: entry.botId ?? "",
    chatId: entry.chatId ?? "",
  });
};

export type UsageItem = { used: number; limit: number };

export type UsageSummary = {
  // False on the free plan: nothing is allowed, so there is no window.
  paid: boolean;
  window: UsageWindow | null;
  // Server clock (ms) when the summary was read; lets the page render the countdown consistently.
  now: number;
  aiTokens: UsageItem;
  sandboxSeconds: UsageItem;
  sandboxes: UsageItem;
};

// Ledger totals for the user's current window plus the live sandbox count.
export const getUsageSummary = async (userId: string, force = false): Promise<UsageSummary> => {
  const period = await getBillingPeriod(userId, force);
  const window = period ? getUsageWindow(period.periodStart) : null;

  const [totals, [{ value: sandboxCount }]] = await Promise.all([
    window
      ? db
          .select({ kind: usageEvents.kind, total: sql<string>`coalesce(sum(${usageEvents.amount}), 0)` })
          .from(usageEvents)
          .where(
            and(
              eq(usageEvents.userId, userId),
              gte(usageEvents.createdAt, window.start),
              lt(usageEvents.createdAt, window.end),
            ),
          )
          .groupBy(usageEvents.kind)
      : Promise.resolve([]),
    db.select({ value: count() }).from(bots).where(eq(bots.userId, userId)),
  ]);

  // neon-http returns sums as strings.
  const used = (kind: UsageKind) => Number(totals.find((t) => t.kind === kind)?.total ?? 0);

  return {
    paid: period !== null,
    window,
    now: Date.now(),
    aiTokens: { used: used("ai_tokens"), limit: USAGE_LIMITS.aiTokens },
    sandboxSeconds: { used: used("sandbox_seconds"), limit: USAGE_LIMITS.sandboxSeconds },
    sandboxes: { used: Number(sandboxCount), limit: USAGE_LIMITS.sandboxes },
  };
};

// Why the user can't spend more right now, or null when they are within every limit.
export const getBlockReason = (summary: UsageSummary): string | null => {
  if (!summary.paid) return "Upgrade to the Pro plan to use bots and sandboxes";
  if (summary.aiTokens.used >= summary.aiTokens.limit) return "You've used all your AI tokens for this period";
  if (summary.sandboxSeconds.used >= summary.sandboxSeconds.limit) {
    return "You've used all your sandbox time for this period";
  }
  return null;
};
