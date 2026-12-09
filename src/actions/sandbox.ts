"use server";

import * as Sentry from "@sentry/nextjs";
import { and, eq } from "drizzle-orm";

import { db } from "@/db";
import { chats } from "@/db/schema";
import { requireAuth } from "@/lib/auth-utils";
import { hasPaidPlan, UPGRADE_REQUIRED } from "@/lib/billing";
import { getBotVncUrl } from "@/lib/daytona";
import { getBlockReason, getUsageSummary, recordUsage } from "@/lib/usage";
import { DESKTOP_SESSION_SECONDS } from "@/lib/usage-limits";

// Returns a noVNC URL for the sandbox of the chat's bot; only the chat's owner can get one.
export const getChatDesktopUrl = async (
  chatId: string,
): Promise<{ ok: true; url: string } | { ok: false; error: string; upgradeRequired?: true; limitReached?: true }> => {
  const { userId } = await requireAuth();

  // Connecting to a sandbox desktop is a paid feature.
  if (!(await hasPaidPlan())) {
    Sentry.logger.info("Desktop blocked: paid plan required", { userId, chatId });
    return UPGRADE_REQUIRED;
  }

  // Usage ledger: refuse once the period's sandbox time (or tokens) is spent.
  const blocked = getBlockReason(await getUsageSummary(userId));
  if (blocked) {
    Sentry.logger.warn("Desktop blocked: usage limit reached", { userId, chatId, reason: blocked });
    return { ok: false, error: blocked, limitReached: true };
  }

  const chat = await db.query.chats.findFirst({
    where: and(eq(chats.id, chatId), eq(chats.userId, userId)),
    with: { members: { with: { bot: { columns: { sandboxId: true } } }, limit: 1 } },
  });
  const sandboxId = chat?.members[0]?.bot.sandboxId;
  if (!sandboxId) {
    Sentry.logger.warn("Desktop requested for chat without sandbox", { userId, chatId });
    return { ok: false, error: "This chat has no sandbox" };
  }

  try {
    const url = await getBotVncUrl(sandboxId);
    // Opening the live desktop is charged as a flat slice of sandbox time.
    await recordUsage({ userId, kind: "sandbox_seconds", amount: DESKTOP_SESSION_SECONDS, chatId });
    Sentry.logger.info("Desktop session started", { userId, chatId, sandboxId });
    return { ok: true, url };
  } catch (error) {
    // Surfaces the real cause (e.g. missing DAYTONA_API_KEY) in the runtime logs instead of hiding it.
    Sentry.logger.error("getChatDesktopUrl failed", {
      userId,
      chatId,
      sandboxId,
      reason: error instanceof Error ? error.message : String(error),
    });
    Sentry.captureException(error);
    return { ok: false, error: "Couldn't start the desktop" };
  }
};
