import "server-only";

import { and, asc, eq } from "drizzle-orm";
import { cache } from "react";

import { db } from "@/db";
import { chats } from "@/db/schema";
import { requireAuth } from "@/lib/auth-utils";

// A single chat with display fields already resolved from its first member bot.
export interface ChatDetail {
  id: string;
  name: string;
  avatar: string;
  // The first member bot, for editing.
  bot: { id: string; name: string; job: string; instructions: string | null; avatar: string };
}

// Loads one chat by id, scoped to the signed-in Clerk user (taken from the session,
// never the client) so another user's chat id resolves to null. Group chats are not
// handled yet: the first member bot supplies the name and avatar.
export const getChat = cache(async (chatId: string): Promise<ChatDetail | null> => {
  const { userId } = await requireAuth();

  const chat = await db.query.chats.findFirst({
    where: and(eq(chats.id, chatId), eq(chats.userId, userId)),
    with: {
      members: {
        with: { bot: true },
        orderBy: (members) => asc(members.joinedAt),
        limit: 1,
      },
    },
  });

  const bot = chat?.members[0]?.bot;
  // Unknown, foreign, or memberless chats all count as not found.
  if (!chat || !bot) return null;

  return {
    id: chat.id,
    name: chat.name ?? bot.name,
    avatar: bot.avatar,
    bot: {
      id: bot.id,
      name: bot.name,
      job: bot.job,
      instructions: bot.instructions,
      avatar: bot.avatar,
    },
  };
});
