import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

import { bots, chats } from "./schema";

/** Insert schema for the `bots` table, derived from the Drizzle schema. */
export const insertBotSchema = createInsertSchema(bots, {
  name: (schema) => schema.trim().min(1, "Give your bot a name").max(50),
  job: (schema) => schema.trim().min(1, "Describe the bot's job").max(100),
  instructions: (schema) => schema.trim().max(2000),
});

/**
 * Fields the user provides. `id`, `userId`, `sandboxId` and `createdAt` are
 * set by the server / database, never by the client.
 */
export const createBotSchema = insertBotSchema.pick({
  name: true,
  job: true,
  instructions: true,
  avatar: true,
});

/** Editing a bot changes the same user-provided fields as creating one. */
export const updateBotSchema = createBotSchema;

export type CreateBotInput = z.input<typeof createBotSchema>;

/** Insert schema for the `chats` table, derived from the Drizzle schema. */
const insertChatSchema = createInsertSchema(chats);

/** A group chat: a required name plus the bots in it. `userId`, `kind` and ids are set by the server. */
export const createGroupChatSchema = insertChatSchema.pick({ name: true }).extend({
  name: z.string().trim().min(1, "Name the group").max(50),
  botIds: z.array(z.string()).min(2, "Pick at least two bots"),
});

/** Editing a group changes the same fields as creating one: its name and its members. */
export const updateGroupChatSchema = createGroupChatSchema;

export type CreateGroupChatInput = z.input<typeof createGroupChatSchema>;
