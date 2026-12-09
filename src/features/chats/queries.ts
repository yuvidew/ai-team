import "server-only";

import { and, asc, eq } from "drizzle-orm";
import { cache } from "react";

import { db } from "@/db";
import { chats } from "@/db/schema";
import { requireAuth } from "@/lib/auth-utils";

// A single chat with display fields already resolved from its member bots.
export interface ChatDetail {
  id: string;
  name: string;
  kind: "direct" | "group";
  // Avatar seeds of every member bot, in join order.
  avatars: string[];
  // Member bots in join order; a direct chat has exactly one (editable from the header).
  bots: { id: string; name: string; job: string; instructions: string | null; avatar: string }[];
}

// Loads one chat by id, scoped to the signed-in Clerk user (taken from the session,
// never the client) so another user's chat id resolves to null. Direct chats take the
// bot's name; group chats use their own name.
export const getChat = cache(async (chatId: string): Promise<ChatDetail | null> => {
  const { userId } = await requireAuth();

  const chat = await db.query.chats.findFirst({
    where: and(eq(chats.id, chatId), eq(chats.userId, userId)),
    with: {
      members: {
        with: { bot: true },
        orderBy: (members) => asc(members.joinedAt),
      },
    },
  });

  const bot = chat?.members[0]?.bot;
  // Unknown, foreign, or memberless chats all count as not found.
  if (!chat || !bot) return null;

  return {
    id: chat.id,
    name: chat.name ?? bot.name,
    kind: chat.kind,
    avatars: chat.members.map((m) => m.bot.avatar),
    bots: chat.members.map(({ bot: b }) => ({
      id: b.id,
      name: b.name,
      job: b.job,
      instructions: b.instructions,
      avatar: b.avatar,
    })),
  };
});
