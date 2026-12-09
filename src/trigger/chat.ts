import { anthropic } from "@ai-sdk/anthropic";
import { chat } from "@trigger.dev/sdk/ai";
import { hasToolCall, stepCountIs } from "ai";
import { z } from "zod";
import { asc, eq } from "drizzle-orm";

import { db } from "@/db";
import { chats } from "@/db/schema";
import { buildBotInstructions } from "@/lib/bot-prompt";
import { getBotSandbox, readBotMemory } from "@/lib/daytona";
import { createHandoffTool } from "./handoff-tool";
import { createSandboxTools } from "./sandbox-tools";

// Durable chat agent: replies as the chat's bot. The transcript is kept in the default
// (platform) storage, keyed by chatId, so history survives reloads and run restarts.
export const aiChat = chat.agent({
  id: "ai-chat",
  // Per-message transport metadata: in group chats the UI says which bot answers this turn.
  // It is browser input, so it is only ever matched against the chat's own members below.
  // Defaults to {} because direct chats send no metadata, and a bare z.object would reject undefined.
  clientDataSchema: z.object({ botId: z.string().optional() }).optional().default({}),
  // Schema-only copy of the tool set: lets the SDK re-apply each tool's toModelOutput on later turns.
  // Its executes are never called; the real, sandbox-bound set is built per run below.
  tools: createSandboxTools(async () => {
    throw new Error("Sandbox tools are not bound to a bot here");
  }),
  run: async ({ chatId, messages, clientData, signal, streamText }) => {
    // Loaded by chatId only: the session can only be started by the chat's owner (see src/actions/chat.ts).
    const row = await db.query.chats.findFirst({
      where: eq(chats.id, chatId),
      with: { members: { with: { bot: true }, orderBy: (m) => asc(m.joinedAt) } },
    });
    if (!row) throw new Error("Chat not found");

    // Direct chats always use their one bot; group chats reply as the bot picked for this turn.
    const bot =
      row.kind === "group"
        ? row.members.find((m) => m.botId === clientData?.botId)?.bot
        : row.members[0]?.bot;
    if (!bot) throw new Error(row.kind === "group" ? "Pick a bot from this group" : "Chat not found");

    // Sandbox-bound tools for this bot. The sandbox is looked up (and started if idle) on first use.
    const sandboxTools = bot.sandboxId
      ? createSandboxTools(() => getBotSandbox(bot.sandboxId!))
      : undefined;

    // Memory is loaded every turn and put in the prompt, so recall never depends on the model choosing to read it.
    // Reading starts the sandbox if idle; the tools share the same started sandbox afterwards.
    const memory = bot.sandboxId ? await readBotMemory(await getBotSandbox(bot.sandboxId)) : "";

    // Group chats also get `handoff`, limited to the chat's other bots.
    const isGroup = row.kind === "group";
    const colleagues = row.members
      .filter((m) => m.botId !== bot.id)
      .map((m) => ({ id: m.botId, name: m.bot.name, job: m.bot.job }));
    const handoffTool = isGroup && colleagues.length > 0 ? createHandoffTool(colleagues) : undefined;
    const tools = sandboxTools || handoffTool ? { ...sandboxTools, ...handoffTool } : undefined;

    // Stamps the replying bot on the streamed message so group chats can show its avatar.
    chat.setUIMessageStreamOptions({ messageMetadata: () => ({ botId: bot.id }) });

    // `streamText` comes from the run argument so the SDK's managed options apply.
    return streamText({
      model: anthropic(process.env.AI_MODEL!),
      instructions: buildBotInstructions(
        bot,
        isGroup ? { members: row.members.map((m) => ({ name: m.bot.name, job: m.bot.job })) } : undefined,
        memory,
      ),
      messages,
      tools,
      // Lets the agent chain many tool calls (look, act, look again) within one turn.
      // A handoff ends the turn so the next bot answers instead of this one.
      stopWhen: [stepCountIs(30), hasToolCall("handoff")],
      abortSignal: signal,
    });
  },
});
