"use server";

import { and, eq, inArray } from "drizzle-orm";

import { db } from "@/db";
import { revalidatePath } from "next/cache";
import { nanoid } from "nanoid";
import { bots, chatMembers, chats } from "@/db/schema";
import { createBotSchema, updateBotSchema } from "@/db/validators";
import { requireAuth } from "@/lib/auth-utils";
import { hasPaidPlan, UPGRADE_REQUIRED } from "@/lib/billing";
import { getBlockReason, getUsageSummary } from "@/lib/usage";
import { createBotSandbox, deleteBotSandbox } from "@/lib/daytona";

export type CreateBotResult =
  | { ok: true; id: string }
  | { ok: false; error: string; upgradeRequired?: true; limitReached?: true };

// Creates a bot plus its direct chat and chat member in one atomic batch.
export const createBot = async (input: unknown): Promise<CreateBotResult> => {
  // Redirects to sign-in when there is no session.
  const { userId } = await requireAuth();

  // Creating a bot also provisions its sandbox, so both are paid features.
  if (!(await hasPaidPlan())) return UPGRADE_REQUIRED;

  // Usage ledger: a bot brings a sandbox with it, so cap how many exist and refuse once the period allowance is spent.
  const usage = await getUsageSummary(userId);
  const blocked = getBlockReason(usage);
  if (blocked) return { ok: false, error: blocked, limitReached: true };
  if (usage.sandboxes.used >= usage.sandboxes.limit) {
    return {
      ok: false,
      error: `You can have up to ${usage.sandboxes.limit} bots (one sandbox each). Delete one to add another.`,
      limitReached: true,
    };
  }

  const parsed = createBotSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid bot details",
    };
  }

  const { instructions, ...rest } = parsed.data;

  // IDs are generated up front so the three inserts can run in one batch
  // (a single atomic round trip on neon-http).
  const botId = nanoid();
  const chatId = nanoid();

  // The sandbox is requested first so its id can be stored with the bot row.
  let sandboxId: string;
  try {
    sandboxId = await createBotSandbox(botId);
  } catch {
    return { ok: false, error: "Couldn't create the bot's sandbox" };
  }

  try {
    await db.batch([
      db.insert(bots).values({
        ...rest,
        id: botId,
        instructions: instructions || null,
        userId,
        sandboxId,
      }),
      // Direct chat: no name, it displays the bot's name.
      db.insert(chats).values({ id: chatId, userId, kind: "direct" }),
      db.insert(chatMembers).values({ chatId, botId }),
    ]);
  } catch (error) {
    // Avoid leaking an orphaned sandbox when the DB write fails.
    await deleteBotSandbox(sandboxId).catch(() => {});
    throw error;
  }

  // Re-renders the dashboard layout so the sidebar chat list picks up the new chat.
  revalidatePath("/", "layout");

  return { ok: true, id: botId };
};

export type UpdateBotResult = { ok: true } | { ok: false; error: string; upgradeRequired?: true };

// Updates one of the signed-in user's bots. The userId filter means a foreign bot id matches no row.
export const updateBot = async (
  botId: string,
  input: unknown,
): Promise<UpdateBotResult> => {
  const { userId } = await requireAuth();

  if (!(await hasPaidPlan())) return UPGRADE_REQUIRED;

  const parsed = updateBotSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid bot details",
    };
  }

  const { name, job, avatar, instructions } = parsed.data;

  // Fields are picked explicitly; nothing client-supplied is spread into set().
  const updated = await db
    .update(bots)
    .set({ name, job, avatar, instructions: instructions || null })
    .where(and(eq(bots.id, botId), eq(bots.userId, userId)))
    .returning({ id: bots.id });

  if (updated.length === 0) return { ok: false, error: "Bot not found" };

  // Refreshes the sidebar list and the chat header.
  revalidatePath("/", "layout");

  return { ok: true };
};

export type DeleteBotResult = { ok: true } | { ok: false; error: string };

// Deletes one of the signed-in user's bots together with its direct chats.
// Chat members cascade from both sides; group chats the bot belonged to survive.
export const deleteBot = async (botId: string): Promise<DeleteBotResult> => {
  const { userId } = await requireAuth();

  // Ownership check first: the batch below must never touch another user's data.
  const bot = await db.query.bots.findFirst({
    where: and(eq(bots.id, botId), eq(bots.userId, userId)),
    columns: { id: true, sandboxId: true },
  });
  if (!bot) return { ok: false, error: "Bot not found" };

  // Sandbox goes first: if it can't be deleted the bot stays, so nothing is orphaned.
  if (bot.sandboxId) {
    try {
      await deleteBotSandbox(bot.sandboxId);
    } catch {
      return { ok: false, error: "Couldn't delete the bot's sandbox" };
    }
  }

  await db.batch([
    db.delete(chats).where(
      and(
        eq(chats.userId, userId),
        eq(chats.kind, "direct"),
        inArray(
          chats.id,
          db
            .select({ id: chatMembers.chatId })
            .from(chatMembers)
            .where(eq(chatMembers.botId, botId)),
        ),
      ),
    ),
    db.delete(bots).where(and(eq(bots.id, botId), eq(bots.userId, userId))),
  ]);

  revalidatePath("/", "layout");

  return { ok: true };
};
