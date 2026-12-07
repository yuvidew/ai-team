"use server";

import { db } from "@/db";
import { revalidatePath } from "next/cache";
import { nanoid } from "nanoid";
import { bots, chatMembers, chats } from "@/db/schema";
import { createBotSchema } from "@/db/validators";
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
