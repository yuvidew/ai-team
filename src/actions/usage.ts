"use server";

import * as Sentry from "@sentry/nextjs";

import { requireAuth } from "@/lib/auth-utils";
import { getBlockReason, getUsageSummary } from "@/lib/usage";

export type UsageCheckResult =
  | { ok: true }
  | { ok: false; error: string; upgradeRequired?: true; limitReached?: true };

// Cheap pre-flight check before a chat message is sent: tells the client whether the user is on the
// paid plan and still inside their period allowance, so it can show a toast instead of a failed run.
export const checkChatAllowed = async (): Promise<UsageCheckResult> => {
  const { userId } = await requireAuth();

  const summary = await getUsageSummary(userId);
  const reason = getBlockReason(summary);
  if (!reason) return { ok: true };

  Sentry.logger.info("Chat message pre-flight blocked", { userId, reason, paid: summary.paid });

  return summary.paid
    ? { ok: false, error: reason, limitReached: true }
    : { ok: false, error: reason, upgradeRequired: true };
};
