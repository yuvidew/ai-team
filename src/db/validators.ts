import { createInsertSchema } from "drizzle-zod";
import type { z } from "zod";

import { bots } from "./schema";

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
