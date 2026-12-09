import * as Sentry from "@sentry/node";
import { tool } from "ai";
import { z } from "zod";

// A group member a bot can pass the conversation to.
export interface HandoffTarget {
  id: string;
  name: string;
  job: string;
}

// What the handoff tool returns; the chat UI reads it to route the next turn to `botId`.
export type HandoffResult =
  | { ok: true; botId: string; botName: string; reason: string }
  | { ok: false; error: string };

/**
 * Builds the group-chat `handoff` tool for one bot.
 * It only validates and reports the target: the browser starts the next turn as that bot once this one ends
 * (see `useHandoff` in chat-view), so the target is limited to the chat's other members by an enum.
 * @param colleagues The other bots in the group (never the calling bot itself).
 */
export const createHandoffTool = (colleagues: HandoffTarget[]) => {
  // z.enum needs a non-empty tuple; callers only build this for groups with at least one other bot.
  const names = colleagues.map((c) => c.name) as [string, ...string[]];

  return {
    handoff: tool({
      description:
        "Pass the user's request to another bot in this group chat when it is clearly better suited to that bot's job than yours. The other bot replies next, so do not answer the request yourself after calling this. Only hand off to a bot listed in this group, never to yourself.",
      inputSchema: z.object({
        bot: z.enum(names).describe("Name of the bot that should take over"),
        reason: z
          .string()
          .describe("One short sentence on why that bot fits better; the user and the next bot both see it"),
      }),
      execute: async ({ bot, reason }): Promise<HandoffResult> => {
        const target = colleagues.find((c) => c.name === bot);
        if (!target) {
          Sentry.logger.warn("Handoff to unknown bot", { target: bot });
          return { ok: false, error: `${bot} is not in this group` };
        }
        Sentry.logger.info("Handoff", { toBotId: target.id, toBotName: target.name, reason });
        return { ok: true, botId: target.id, botName: target.name, reason };
      },
    }),
  };
};
