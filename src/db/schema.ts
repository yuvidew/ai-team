import { relations } from "drizzle-orm";
import {
  index,
  integer,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
} from "drizzle-orm/pg-core";
import { nanoid } from "nanoid";

export const bots = pgTable(
  "bots",
  {
    id: text("id").primaryKey().$defaultFn(() => nanoid()),
    // Third-party (Clerk) user ID
    userId: text("user_id").notNull(),
    name: text("name").notNull(),
    // Seed for the bot's face
    avatar: text("avatar")
      .notNull()
      .$defaultFn(() => nanoid()),
    // What the bot is for, in a phrase
    job: text("job").notNull(),
    // How it should go about the job
    instructions: text("instructions"),
    // Third-party (Daytona) sandbox ID, created together with the bot
    sandboxId: text("sandbox_id"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (table) => [index("bots_user_id_idx").on(table.userId)],
);

export type Bot = typeof bots.$inferSelect;
export type NewBot = typeof bots.$inferInsert;

export const chatKind = pgEnum("chat_kind", ["direct", "group"]);

export const chats = pgTable(
  "chats",
  {
    id: text("id").primaryKey().$defaultFn(() => nanoid()),
    // Third-party (Clerk) user ID
    userId: text("user_id").notNull(),
    kind: chatKind("kind").notNull().default("direct"),
    // Null for direct chats, which use the bot's name
    name: text("name"),
    lastMessagePreview: text("last_message_preview"),
    lastMessageAt: timestamp("last_message_at").notNull().defaultNow(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (table) => [index("chats_user_id_idx").on(table.userId)],
);

export const chatMembers = pgTable(
  "chat_members",
  {
    chatId: text("chat_id")
      .notNull()
      .references(() => chats.id, { onDelete: "cascade" }),
    botId: text("bot_id")
      .notNull()
      .references(() => bots.id, { onDelete: "cascade" }),
    joinedAt: timestamp("joined_at").notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.chatId, table.botId] }),
    index("chat_members_bot_id_idx").on(table.botId),
  ],
);

export const botsRelations = relations(bots, ({ many }) => ({
  memberships: many(chatMembers),
}));

export const chatsRelations = relations(chats, ({ many }) => ({
  members: many(chatMembers),
}));

export const chatMembersRelations = relations(chatMembers, ({ one }) => ({
  chat: one(chats, { fields: [chatMembers.chatId], references: [chats.id] }),
  bot: one(bots, { fields: [chatMembers.botId], references: [bots.id] }),
}));

export type Chat = typeof chats.$inferSelect;
export type NewChat = typeof chats.$inferInsert;
export type ChatMember = typeof chatMembers.$inferSelect;

// What a usage ledger row measures: model tokens, or seconds of sandbox runtime.
export const usageKind = pgEnum("usage_kind", ["ai_tokens", "sandbox_seconds"]);

// Append-only usage ledger. A period's usage is the sum of its rows, so a new
// billing period "resets" simply by starting the sum at a later date.
export const usageEvents = pgTable(
  "usage_events",
  {
    id: text("id").primaryKey().$defaultFn(() => nanoid()),
    // Third-party (Clerk) user ID
    userId: text("user_id").notNull(),
    kind: usageKind("kind").notNull(),
    // Tokens or seconds, depending on `kind`
    amount: integer("amount").notNull(),
    // Plain ids (no foreign keys) so the ledger survives bot and chat deletion
    botId: text("bot_id"),
    chatId: text("chat_id"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (table) => [index("usage_events_user_created_idx").on(table.userId, table.createdAt)],
);

// Cached copy of each user's subscription period (from Clerk), so the Trigger worker can
// find the usage window without calling Clerk on every message.
export const billingPeriods = pgTable("billing_periods", {
  userId: text("user_id").primaryKey(),
  // Start of the current subscription period; monthly usage windows are anchored to it
  periodStart: timestamp("period_start").notNull(),
  // End of the current subscription period
  periodEnd: timestamp("period_end").notNull(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export type UsageEvent = typeof usageEvents.$inferSelect;
