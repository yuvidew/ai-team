"use server";

import { auth } from "@clerk/nextjs/server";
import * as Sentry from "@sentry/nextjs";
import { auth as triggerAuth } from "@trigger.dev/sdk";
import { chat, defaultStorage, type ChatStartSessionParams } from "@trigger.dev/sdk/ai";
import { and, eq, inArray, notInArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { nanoid } from "nanoid";

import { db } from "@/db";
import { bots, chatMembers, chats } from "@/db/schema";
import { createGroupChatSchema, updateGroupChatSchema } from "@/db/validators";
import { requireAuth } from "@/lib/auth-utils";
import { hasPaidPlan, PAID_PLAN, UPGRADE_REQUIRED } from "@/lib/billing";
import { getBlockReason, getUsageSummary } from "@/lib/usage";
import type { aiChat } from "@/trigger/chat";

// Throws unless the signed-in user owns this chat; chatId comes from the browser so it can't be trusted.
const assertChatOwner = async (chatId: string) => {
  const { userId, has } = await auth();
  if (!userId) {
    Sentry.logger.warn("Chat access denied: unauthenticated", { chatId });
    throw new Error("Unauthorized");
  }
  // Using a bot (any chat session) needs the paid plan; the client shows the upgrade toast before getting here.
  if (!has({ plan: PAID_PLAN })) {
    Sentry.logger.info("Chat access denied: paid plan required", { userId, chatId });
    throw new Error(UPGRADE_REQUIRED.error);
  }

  const owned = await db.query.chats.findFirst({
    where: and(eq(chats.id, chatId), eq(chats.userId, userId)),
    columns: { id: true },
  });
  if (!owned) {
    Sentry.logger.warn("Chat access denied: not the owner or missing", { userId, chatId });
    throw new Error("Chat not found");
  }
};

const start = chat.createStartSessionAction<typeof aiChat>("ai-chat");

// Creates the chat's Trigger session (and first run) for its owner.
export const startChatSession = async (params: ChatStartSessionParams<typeof aiChat>) => {
  await assertChatOwner(params.chatId);
  // Usage ledger: no new session once the period allowance is spent (the worker re-checks every message).
  const { userId } = await auth();
  const blocked = getBlockReason(await getUsageSummary(userId!));
  if (blocked) {
    Sentry.logger.warn("startChatSession blocked: usage limit reached", { userId, chatId: params.chatId, reason: blocked });
    throw new Error(blocked);
  }
  Sentry.logger.info("Chat session starting", { userId, chatId: params.chatId });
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
  | { ok: false; error: string; upgradeRequired?: true };

// Creates a group chat with the chosen bots in one atomic batch; every bot must belong to the user.
export const createGroupChat = async (input: unknown): Promise<CreateGroupChatResult> => {
  const { userId } = await requireAuth();

  if (!(await hasPaidPlan())) {
    Sentry.logger.info("createGroupChat blocked: paid plan required", { userId });
    return UPGRADE_REQUIRED;
  }

  const parsed = createGroupChatSchema.safeParse(input);
  if (!parsed.success) {
    Sentry.logger.warn("createGroupChat validation failed", { userId, issue: parsed.error.issues[0]?.message ?? "unknown" });
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid group details" };
  }

  const botIds = [...new Set(parsed.data.botIds)];
  const owned = await db.query.bots.findMany({
    where: and(inArray(bots.id, botIds), eq(bots.userId, userId)),
    columns: { id: true },
  });
  if (owned.length !== botIds.length || botIds.length < 2) {
    Sentry.logger.warn("createGroupChat rejected: bad bot selection", {
      userId,
      requested: botIds.length,
      owned: owned.length,
    });
    return { ok: false, error: "Pick at least two of your bots" };
  }

  const chatId = nanoid();
  await db.batch([
    db.insert(chats).values({ id: chatId, userId, kind: "group", name: parsed.data.name }),
    db.insert(chatMembers).values(botIds.map((botId) => ({ chatId, botId }))),
  ]);

  // Refreshes the sidebar chat list.
  revalidatePath("/", "layout");
  Sentry.logger.info("Group chat created", { userId, chatId, memberCount: botIds.length });
  return { ok: true, id: chatId };
};

export type UpdateGroupChatResult = { ok: true } | { ok: false; error: string };

// Renames a group and syncs its members (adds new bots, removes dropped ones) for its owner.
export const updateGroupChat = async (chatId: string, input: unknown): Promise<UpdateGroupChatResult> => {
  const { userId } = await requireAuth();

  const parsed = updateGroupChatSchema.safeParse(input);
  if (!parsed.success) {
    Sentry.logger.warn("updateGroupChat validation failed", { userId, chatId, issue: parsed.error.issues[0]?.message ?? "unknown" });
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid group details" };
  }

  // The kind filter keeps this from ever touching a direct chat.
  const group = await db.query.chats.findFirst({
    where: and(eq(chats.id, chatId), eq(chats.userId, userId), eq(chats.kind, "group")),
    with: { members: { columns: { botId: true } } },
  });
  if (!group) {
    Sentry.logger.warn("updateGroupChat: group not found for user", { userId, chatId });
    return { ok: false, error: "Group not found" };
  }

  const botIds = [...new Set(parsed.data.botIds)];
  const owned = await db.query.bots.findMany({
    where: and(inArray(bots.id, botIds), eq(bots.userId, userId)),
    columns: { id: true },
  });
  if (owned.length !== botIds.length || botIds.length < 2) {
    Sentry.logger.warn("updateGroupChat rejected: bad bot selection", { userId, chatId, requested: botIds.length, owned: owned.length });
    return { ok: false, error: "Pick at least two of your bots" };
  }

  const existing = new Set(group.members.map((m) => m.botId));
  const added = botIds.filter((id) => !existing.has(id));

  await db.batch([
    db.update(chats).set({ name: parsed.data.name }).where(eq(chats.id, chatId)),
    // Members not in the new list are removed; their past messages stay in the transcript.
    db.delete(chatMembers).where(and(eq(chatMembers.chatId, chatId), notInArray(chatMembers.botId, botIds))),
    // onConflictDoNothing keeps a double submit from failing on the (chat, bot) key.
    ...(added.length > 0
      ? [db.insert(chatMembers).values(added.map((botId) => ({ chatId, botId }))).onConflictDoNothing()]
      : []),
  ]);

  revalidatePath("/", "layout");
  Sentry.logger.info("Group chat updated", { userId, chatId, memberCount: botIds.length, added: added.length });
  return { ok: true };
};

export type DeleteGroupChatResult = { ok: true } | { ok: false; error: string };

// Deletes a group chat (members cascade); the bots themselves are untouched.
export const deleteGroupChat = async (chatId: string): Promise<DeleteGroupChatResult> => {
  const { userId } = await requireAuth();

  const deleted = await db
    .delete(chats)
    .where(and(eq(chats.id, chatId), eq(chats.userId, userId), eq(chats.kind, "group")))
    .returning({ id: chats.id });
  if (deleted.length === 0) {
    Sentry.logger.warn("deleteGroupChat: group not found for user", { userId, chatId });
    return { ok: false, error: "Group not found" };
  }

  revalidatePath("/", "layout");
  Sentry.logger.info("Group chat deleted", { userId, chatId });
  return { ok: true };
};
