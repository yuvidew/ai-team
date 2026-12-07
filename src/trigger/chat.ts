import { anthropic } from "@ai-sdk/anthropic";
import { chat } from "@trigger.dev/sdk/ai";
import { asc, eq } from "drizzle-orm";

import { db } from "@/db";
import { chats } from "@/db/schema";

// Durable chat agent: replies as the chat's bot. The transcript is kept in the default
// (platform) storage, keyed by chatId, so history survives reloads and run restarts.
export const aiChat = chat.agent({
  id: "ai-chat",
  run: async ({ chatId, messages, signal, streamText }) => {
    // Loaded by chatId only: the session can only be started by the chat's owner (see src/actions/chat.ts).
    const row = await db.query.chats.findFirst({
      where: eq(chats.id, chatId),
      with: { members: { with: { bot: true }, orderBy: (m) => asc(m.joinedAt), limit: 1 } },
    });
    const bot = row?.members[0]?.bot;
    if (!bot) throw new Error("Chat not found");

    // `streamText` comes from the run argument so the SDK's managed options apply.
    return streamText({
      model: anthropic(process.env.AI_MODEL!),
      instructions: `You are ${bot.name}, ${bot.job}.${bot.instructions ? `\n\n${bot.instructions}` : ""}`,
      messages,
      abortSignal: signal,
    });
  },
});
