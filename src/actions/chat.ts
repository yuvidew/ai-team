"use server";

import { auth } from "@clerk/nextjs/server";
import { auth as triggerAuth } from "@trigger.dev/sdk";
import { chat, defaultStorage, type ChatStartSessionParams } from "@trigger.dev/sdk/ai";
import { and, eq } from "drizzle-orm";

import { db } from "@/db";
import { chats } from "@/db/schema";
import type { aiChat } from "@/trigger/chat";

// Throws unless the signed-in user owns this chat; chatId comes from the browser so it can't be trusted.
const assertChatOwner = async (chatId: string) => {
  const { userId } = await auth();
  if (!userId) throw new Error("Unauthorized");

  const owned = await db.query.chats.findFirst({
    where: and(eq(chats.id, chatId), eq(chats.userId, userId)),
    columns: { id: true },
  });
  if (!owned) throw new Error("Chat not found");
};

const start = chat.createStartSessionAction<typeof aiChat>("ai-chat");

// Creates the chat's Trigger session (and first run) for its owner.
export const startChatSession = async (params: ChatStartSessionParams<typeof aiChat>) => {
  await assertChatOwner(params.chatId);
  return start(params);
};

// Mints a token scoped to this chat's session only; the transport calls it to refresh.
export const mintChatAccessToken = async (chatId: string) => {
  await assertChatOwner(chatId);
  return triggerAuth.createPublicToken({
    scopes: { read: { sessions: chatId }, write: { sessions: chatId } },
    expirationTime: "1h",
  });
};

const load = chat.createLoadTranscriptAction(defaultStorage);

// Reads a chat's saved transcript for its owner.
export const loadTranscript = async (params: Parameters<typeof load>[0]) => {
  await assertChatOwner(params.chatId);
  return load(params);
};
