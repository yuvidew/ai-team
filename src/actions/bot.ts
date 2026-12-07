"use server";

import { db } from "@/db";
import { bots } from "@/db/schema";
import { createBotSchema } from "@/db/validators";
import { requireAuth } from "@/lib/auth-utils";

export type CreateBotResult =
  | { ok: true; id: string }
  | { ok: false; error: string };

export async function createBot(input: unknown): Promise<CreateBotResult> {
  // Redirects to sign-in when there is no session.
  const { userId } = await requireAuth();

  const parsed = createBotSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid bot details",
    };
  }

  const { instructions, ...rest } = parsed.data;

  const [bot] = await db
    .insert(bots)
    .values({ ...rest, instructions: instructions || null, userId })
    .returning({ id: bots.id });

  return { ok: true, id: bot.id };
}
