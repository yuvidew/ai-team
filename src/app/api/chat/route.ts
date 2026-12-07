import { auth } from "@clerk/nextjs/server";
import { anthropic } from "@ai-sdk/anthropic";
import {
  convertToModelMessages,
  createUIMessageStreamResponse,
  streamText,
  toUIMessageStream,
  type UIMessage,
} from "ai";
import { and, asc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";

import { db } from "@/db";
import { chats } from "@/db/schema";

// Streams the bot's reply for a chat. History comes from the client (no persistence yet).
export const POST = async (req: Request) => {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const { messages, chatId }: { messages: UIMessage[]; chatId: string } = await req.json();

    // Scope to the signed-in user so another user's chat id can't be used.
    const chat = await db.query.chats.findFirst({
      where: and(eq(chats.id, chatId), eq(chats.userId, userId)),
      with: { members: { with: { bot: true }, orderBy: (m) => asc(m.joinedAt), limit: 1 } },
    });
    const bot = chat?.members[0]?.bot;
    if (!bot) return NextResponse.json({ error: "Chat not found" }, { status: 404 });

    const result = streamText({
      model: anthropic(process.env.AI_MODEL!),
      instructions: `You are ${bot.name}, ${bot.job}.${bot.instructions ? `\n\n${bot.instructions}` : ""}`,
      messages: await convertToModelMessages(messages),
    });

    return createUIMessageStreamResponse({ stream: toUIMessageStream({ stream: result.stream }) });
  } catch {
    return NextResponse.json({ error: "Something went wrong" }, { status: 500 });
  }
};
