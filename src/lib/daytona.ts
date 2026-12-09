import { Daytona } from "@daytona/sdk";
import * as Sentry from "@sentry/node";

import { MEMORY_FILE } from "@/lib/bot-prompt";
import { SANDBOX_AUTO_STOP_MINUTES } from "@/lib/usage-limits";

// Single Daytona client; reads DAYTONA_API_KEY / DAYTONA_API_URL from the environment.
// The configured URL (app.daytona.io/api) is the v0 platform, so the SDK's `daytona.v0` namespace is used.
// No "server-only" import on purpose: the Trigger.dev worker imports this file too.
const daytona = new Daytona();

// Provisions one sandbox for a bot and returns its id, seeded with a blank memory file.
export const createBotSandbox = async (botId: string) => {
  const startedAt = Date.now();
  const sandbox = await daytona.v0.create({
    name: `bot-${botId}`,
    labels: { botId },
    // Stops idle sandboxes quickly so they don't keep consuming compute (and the user's allowance).
    autoStopInterval: SANDBOX_AUTO_STOP_MINUTES,
  });
  try {
    // Blank on purpose: the bot fills it in over time (see the Memory section of its instructions).
    // A shell command, not fs.uploadFile: uploads need `form-data`, which the Next.js server runtime can't load.
    const res = await sandbox.process.executeCommand(`touch ${MEMORY_FILE}`, undefined, undefined, 30);
    if (res.exitCode !== 0) throw new Error(`Couldn't create ${MEMORY_FILE}: ${res.result}`);
  } catch (error) {
    // Don't leak a half-initialized sandbox; the caller sees the failure and reports it.
    Sentry.logger.error("Sandbox init failed, deleting it", {
      botId,
      sandboxId: sandbox.id,
      reason: error instanceof Error ? error.message : String(error),
    });
    await daytona.v0.delete(sandbox).catch(() => {});
    throw error;
  }
  Sentry.logger.info("Sandbox created", { botId, sandboxId: sandbox.id, durationMs: Date.now() - startedAt });
  return sandbox.id;
};

// Deletes a bot's sandbox by id; an already-missing sandbox (404) counts as deleted.
export const deleteBotSandbox = async (sandboxId: string) => {
  try {
    const sandbox = await daytona.v0.get(sandboxId);
    await daytona.v0.delete(sandbox);
    Sentry.logger.info("Sandbox deleted", { sandboxId });
  } catch (error) {
    if ((error as { statusCode?: number })?.statusCode === 404) {
      Sentry.logger.info("Sandbox already gone (404)", { sandboxId });
      return;
    }
    Sentry.logger.error("Sandbox deletion failed", {
      sandboxId,
      reason: error instanceof Error ? error.message : String(error),
    });
    throw error;
  }
};

// A live sandbox handle, as returned by `getBotSandbox`.
export type BotSandbox = Awaited<ReturnType<typeof daytona.v0.get>>;

// Fetches a bot's sandbox and makes sure it is running (v0 sandboxes auto-stop when idle).
// `onWake` runs when a stopped sandbox had to be started, so callers can charge for the wake-up.
export const getBotSandbox = async (sandboxId: string, onWake?: () => Promise<void> | void): Promise<BotSandbox> => {
  const sandbox = await daytona.v0.get(sandboxId);
  if (sandbox.state !== "started") {
    const startedAt = Date.now();
    Sentry.logger.info("Waking stopped sandbox", { sandboxId, state: String(sandbox.state) });
    await sandbox.start(120);
    Sentry.logger.info("Sandbox woke", { sandboxId, durationMs: Date.now() - startedAt });
    await onWake?.();
  }
  return sandbox;
};

// Caps memory text so a bloated file can't flood the prompt or a tool result.
const MAX_MEMORY_CHARS = 20_000;

// Reads a bot's memory file; a missing file counts as empty memory.
export const readBotMemory = async (sandbox: BotSandbox) => {
  try {
    const buf = await sandbox.fs.downloadFile(MEMORY_FILE);
    return buf.toString("utf-8").slice(0, MAX_MEMORY_CHARS);
  } catch (error) {
    Sentry.logger.warn("Bot memory read failed, treating as empty", {
      reason: error instanceof Error ? error.message : String(error),
    });
    return "";
  }
};

// Replaces a bot's memory file with the given full contents.
export const writeBotMemory = async (sandbox: BotSandbox, content: string) => {
  await sandbox.fs.uploadFile(Buffer.from(content, "utf-8"), MEMORY_FILE);
  Sentry.logger.info("Bot memory written", { sandboxId: sandbox.id, chars: content.length });
};

// Port noVNC listens on once `computerUse.start()` has run.
const NOVNC_PORT = 6080;

// Starts the bot's desktop and returns a signed, iframe-embeddable noVNC URL (valid for one hour).
export const getBotVncUrl = async (sandboxId: string) => {
  const sandbox = await getBotSandbox(sandboxId);
  await sandbox.computerUse.start();
  const { url } = await sandbox.getSignedPreviewUrl(NOVNC_PORT, 3600);
  const vnc = new URL("vnc.html", url.endsWith("/") ? url : `${url}/`);
  // Connect immediately and scale the remote screen to the iframe size.
  vnc.searchParams.set("autoconnect", "true");
  vnc.searchParams.set("resize", "scale");
  vnc.searchParams.set("reconnect", "true");
  return vnc.toString();
};
