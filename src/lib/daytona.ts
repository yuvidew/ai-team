import { Daytona } from "@daytona/sdk";

// Single Daytona client; reads DAYTONA_API_KEY / DAYTONA_API_URL from the environment.
// The configured URL (app.daytona.io/api) is the v0 platform, so the SDK's `daytona.v0` namespace is used.
// No "server-only" import on purpose: the Trigger.dev worker imports this file too.
const daytona = new Daytona();

// Provisions one sandbox for a bot and returns its id. Nothing is run on it.
export const createBotSandbox = async (botId: string) => {
  const sandbox = await daytona.v0.create({
    name: `bot-${botId}`,
    labels: { botId },
  });
  return sandbox.id;
};

// Deletes a bot's sandbox by id; an already-missing sandbox (404) counts as deleted.
export const deleteBotSandbox = async (sandboxId: string) => {
  try {
    const sandbox = await daytona.v0.get(sandboxId);
    await daytona.v0.delete(sandbox);
  } catch (error) {
    if ((error as { statusCode?: number })?.statusCode === 404) return;
    throw error;
  }
};

// A live sandbox handle, as returned by `getBotSandbox`.
export type BotSandbox = Awaited<ReturnType<typeof daytona.v0.get>>;

// Fetches a bot's sandbox and makes sure it is running (v0 sandboxes auto-stop when idle).
export const getBotSandbox = async (sandboxId: string): Promise<BotSandbox> => {
  const sandbox = await daytona.v0.get(sandboxId);
  if (sandbox.state !== "started") await sandbox.start(120);
  return sandbox;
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
