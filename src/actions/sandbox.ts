"use server";

import { and, eq } from "drizzle-orm";

import { db } from "@/db";
import { chats } from "@/db/schema";
import { requireAuth } from "@/lib/auth-utils";
import { hasPaidPlan, UPGRADE_REQUIRED } from "@/lib/billing";
import { getBotVncUrl } from "@/lib/daytona";

// Returns a noVNC URL for the sandbox of the chat's bot; only the chat's owner can get one.
export const getChatDesktopUrl = async (
  chatId: string,
): Promise<{ ok: true; url: string } | { ok: false; error: string; upgradeRequired?: true }> => {
  const { userId } = await requireAuth();

  // Connecting to a sandbox desktop is a paid feature.
  if (!(await hasPaidPlan())) return UPGRADE_REQUIRED;

  const chat = await db.query.chats.findFirst({
    where: and(eq(chats.id, chatId), eq(chats.userId, userId)),
    with: { members: { with: { bot: { columns: { sandboxId: true } } }, limit: 1 } },
  });
  const sandboxId = chat?.members[0]?.bot.sandboxId;
  if (!sandboxId) return { ok: false, error: "This chat has no sandbox" };

  try {
    return { ok: true, url: await getBotVncUrl(sandboxId) };
  } catch (error) {
    // Surfaces the real cause (e.g. missing DAYTONA_API_KEY) in the runtime logs instead of hiding it.
    console.error("getChatDesktopUrl failed", error);
    return { ok: false, error: "Couldn't start the desktop" };
  }
};
