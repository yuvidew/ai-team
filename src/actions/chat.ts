"use server";

import { auth } from "@clerk/nextjs/server";
import { auth as triggerAuth } from "@trigger.dev/sdk";
import { chat, defaultStorage, type ChatStartSessionParams } from "@trigger.dev/sdk/ai";
import { and, eq, inArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { nanoid } from "nanoid";

import { db } from "@/db";
import { bots, chatMembers, chats } from "@/db/schema";
import { createGroupChatSchema } from "@/db/validators";
import { requireAuth } from "@/lib/auth-utils";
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

export type CreateGroupChatResult =
  | { ok: true; id: string }
  | { ok: false; error: string };

// Creates a group chat with the chosen bots in one atomic batch; every bot must belong to the user.
export const createGroupChat = async (input: unknown): Promise<CreateGroupChatResult> => {
  const { userId } = await requireAuth();

  const parsed = createGroupChatSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid group details" };
  }

  const botIds = [...new Set(parsed.data.botIds)];
  const owned = await db.query.bots.findMany({
    where: and(inArray(bots.id, botIds), eq(bots.userId, userId)),
    columns: { id: true },
  });
  if (owned.length !== botIds.length || botIds.length < 2) {
    return { ok: false, error: "Pick at least two of your bots" };
  }

  const chatId = nanoid();
  await db.batch([
    db.insert(chats).values({ id: chatId, userId, kind: "group", name: parsed.data.name }),
    db.insert(chatMembers).values(botIds.map((botId) => ({ chatId, botId }))),
  ]);

  // Refreshes the sidebar chat list.
  revalidatePath("/", "layout");
  return { ok: true, id: chatId };
};
