"use server";

import { and, eq, inArray } from "drizzle-orm";

import { db } from "@/db";
import { revalidatePath } from "next/cache";
import { nanoid } from "nanoid";
import { bots, chatMembers, chats } from "@/db/schema";
import { createBotSchema, updateBotSchema } from "@/db/validators";
import { requireAuth } from "@/lib/auth-utils";

export type CreateBotResult =
  | { ok: true; id: string }
  | { ok: false; error: string };

// Creates a bot plus its direct chat and chat member in one atomic batch.
export const createBot = async (input: unknown): Promise<CreateBotResult> => {
  // Redirects to sign-in when there is no session.
  const { userId } = await requireAuth();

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

  await db.batch([
    db.insert(bots).values({
      ...rest,
      id: botId,
      instructions: instructions || null,
      userId,
    }),
    // Direct chat: no name, it displays the bot's name.
    db.insert(chats).values({ id: chatId, userId, kind: "direct" }),
    db.insert(chatMembers).values({ chatId, botId }),
  ]);

  // Re-renders the dashboard layout so the sidebar chat list picks up the new chat.
  revalidatePath("/", "layout");

  return { ok: true, id: botId };
};

export type UpdateBotResult = { ok: true } | { ok: false; error: string };

// Updates one of the signed-in user's bots. The userId filter means a foreign bot id matches no row.
export const updateBot = async (
  botId: string,
  input: unknown,
): Promise<UpdateBotResult> => {
  const { userId } = await requireAuth();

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
    columns: { id: true },
  });
  if (!bot) return { ok: false, error: "Bot not found" };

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
