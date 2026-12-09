import "server-only";

import { asc, desc, eq } from "drizzle-orm";
import { cache } from "react";

import { db } from "@/db";
import { bots, chats } from "@/db/schema";
import { requireAuth } from "@/lib/auth-utils";

// A chat row for the sidebar: display fields already resolved from the chat's member bots.
export interface SidebarChat {
  id: string;
  name: string;
  // Avatar seeds of every member bot, in join order.
  avatars: string[];
  lastMessagePreview: string | null;
  lastMessageAt: Date;
}

// Lists the signed-in user's chats, newest activity first. Scoped to the Clerk userId
// from the session (never from the client). Direct chats show their bot, group chats their own name and all member avatars.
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
      avatars: chat.members.map((m) => m.bot.avatar),
      lastMessagePreview: chat.lastMessagePreview,
      lastMessageAt: chat.lastMessageAt,
    };
  });
});

// Lists the signed-in user's bots (oldest first) for the group chat picker.
export const getUserBots = cache(async () => {
  const { userId } = await requireAuth();

  return db.query.bots.findMany({
    where: eq(bots.userId, userId),
    orderBy: asc(bots.createdAt),
    columns: { id: true, name: true, avatar: true },
  });
});
