import "server-only";

import { asc, desc, eq } from "drizzle-orm";
import { cache } from "react";

import { db } from "@/db";
import { chats } from "@/db/schema";
import { requireAuth } from "@/lib/auth-utils";

// A chat row for the sidebar: display fields already resolved from the chat's first bot.
export interface SidebarChat {
  id: string;
  name: string;
  avatar: string;
  lastMessagePreview: string | null;
  lastMessageAt: Date;
}

// Lists the signed-in user's chats, newest activity first. Scoped to the Clerk userId
// from the session (never from the client). Group chats fall back to their first bot.
// Wrapped in cache() so the sidebar list and the search dialog share one DB query per request.
export const getUserChats = cache(async (): Promise<SidebarChat[]> => {
  const { userId } = await requireAuth();

  const rows = await db.query.chats.findMany({
    where: eq(chats.userId, userId),
    orderBy: desc(chats.lastMessageAt),
    with: {
      members: {
        with: { bot: true },
        orderBy: (members) => asc(members.joinedAt),
        limit: 1,
      },
    },
  });

  return rows.flatMap((chat) => {
    const bot = chat.members[0]?.bot;
    // A chat without any member has nothing to show an avatar for.
    if (!bot) return [];

    return {
      id: chat.id,
      // Direct chats have no name and display the bot's name.
      name: chat.name ?? bot.name,
      avatar: bot.avatar,
      lastMessagePreview: chat.lastMessagePreview,
      lastMessageAt: chat.lastMessageAt,
    };
  });
});
