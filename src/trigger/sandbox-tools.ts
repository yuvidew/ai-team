import * as Sentry from "@sentry/node";
import { tool } from "ai";
import { z } from "zod";

import { readBotMemory, writeBotMemory, type BotSandbox } from "@/lib/daytona";

// Caps text returned to the model so one noisy command can't flood the context window.
const MAX_OUTPUT_CHARS = 20_000;

// Truncates long text and says so, so the model knows the output is partial.
const truncate = (text: string) =>
  text.length > MAX_OUTPUT_CHARS
    ? `${text.slice(0, MAX_OUTPUT_CHARS)}\n…[truncated ${text.length - MAX_OUTPUT_CHARS} characters]`
    : text;

const modifierSchema = z.enum(["ctrl", "alt", "shift", "cmd"]);

// Result of a screen capture tool: a base64 JPEG the UI may render and the model sees as an image.
export type ScreenImage = { image: string; mediaType: "image/jpeg" };

// Turns a screen capture into an image content part, so the model sees pixels instead of base64 text.
const imageContent = (screen: ScreenImage) => ({
  type: "content" as const,
  value: [
    {
      type: "file" as const,
      mediaType: screen.mediaType,
      data: { type: "data" as const, data: screen.image },
    },
  ],
});

// Lets the tool set charge sandbox time to the user's ledger and stop once their allowance is gone.
export type SandboxMeter = {
  // Seconds of sandbox time the user may still spend (already net of time spent in this run).
  remainingSeconds: () => number;
  // Adds the seconds a tool call took to the ledger.
  record: (seconds: number) => Promise<void>;
};

// Wraps every tool's `execute` so its wall-clock time is recorded, and refuses to start a call
// once the allowance is used up (the model sees the error and wraps up the turn).
const meterTools = <T extends Record<string, unknown>>(tools: T, meter?: SandboxMeter): T => {
  if (!meter) return tools;
  const wrapped: Record<string, unknown> = {};
  for (const [name, def] of Object.entries(tools)) {
    const original = (def as { execute?: (...args: unknown[]) => Promise<unknown> }).execute;
    if (!original) {
      wrapped[name] = def;
      continue;
    }
    wrapped[name] = {
      ...(def as object),
      execute: async (...args: unknown[]) => {
        if (meter.remainingSeconds() <= 0) {
          Sentry.logger.warn("Tool refused: sandbox allowance used up", { tool: name });
          throw new Error("The sandbox time allowance for this billing period is used up. Tell the user.");
        }
        const startedAt = Date.now();
        try {
          const result = await original(...args);
          Sentry.logger.info("Sandbox tool call", { tool: name, durationMs: Date.now() - startedAt, ok: true });
          return result;
        } catch (error) {
          Sentry.logger.error("Sandbox tool call failed", {
            tool: name,
            durationMs: Date.now() - startedAt,
            reason: error instanceof Error ? error.message : String(error),
          });
          throw error;
        } finally {
          // At least one second per call, so many tiny calls can't be free.
          await meter.record(Math.max(1, Math.ceil((Date.now() - startedAt) / 1000)));
        }
      },
    };
  }
  return wrapped as T;
};

/**
 * Builds the computer-use tool set for one bot's sandbox.
 * The sandbox is resolved lazily (and cached) on the first tool call, and the desktop
 * (Xvfb/VNC) is only started the first time a screen tool needs it.
 * `execute` is never invoked when this set is only used for its schemas (see `chat.agent({ tools })`).
 */
export const createSandboxTools = (getSandbox: () => Promise<BotSandbox>, meter?: SandboxMeter) => {
  let sandboxPromise: Promise<BotSandbox> | undefined;
  // Resolved once per run so every tool call talks to the same started sandbox.
  const sandbox = () => (sandboxPromise ??= getSandbox());

  let desktopPromise: Promise<unknown> | undefined;
  // Starts the desktop processes once; screen/mouse/keyboard tools all depend on it.
  const desktop = async () => {
    const sb = await sandbox();
    desktopPromise ??= sb.computerUse.start();
    await desktopPromise;
    return sb;
  };

  // Captures the whole screen as a compressed JPEG.
  const captureScreen = async (): Promise<ScreenImage> => {
    const sb = await desktop();
    const shot = await sb.computerUse.screenshot.takeCompressed({
      format: "jpeg",
      quality: 60,
      showCursor: true,
    });
    if (!shot.screenshot) throw new Error("The screenshot came back empty");
    return { image: shot.screenshot, mediaType: "image/jpeg" };
  };

  const tools = {
    bash: tool({
      description:
        "Run a shell command in your sandbox and return its exit code and output. The call returns when the command finishes; run long-lived processes in the background with their output redirected (for example `cmd > log.txt 2>&1 &`).",
      inputSchema: z.object({
        command: z.string().describe("The shell command to run"),
        cwd: z.string().optional().describe("Working directory; defaults to the sandbox's home"),
        timeoutSeconds: z
          .number()
          .int()
          .min(1)
          .max(300)
          .optional()
          .describe("Seconds to wait before the command is terminated (default 60)"),
      }),
      execute: async ({ command, cwd, timeoutSeconds }) => {
        const sb = await sandbox();
        const res = await sb.process.executeCommand(command, cwd, undefined, timeoutSeconds ?? 60);
        return { exitCode: res.exitCode, output: truncate(res.result ?? "") };
      },
    }),

    readFile: tool({
      description: "Read a text file from your sandbox.",
      inputSchema: z.object({
        path: z.string().describe("File path; relative paths resolve from the sandbox's home"),
      }),
      execute: async ({ path }) => {
        const sb = await sandbox();
        const content = await sb.fs.downloadFile(path);
        return { path, content: truncate(content.toString("utf-8")) };
      },
    }),

    writeFile: tool({
      description: "Write text to a file in your sandbox, replacing it if it already exists.",
      inputSchema: z.object({
        path: z.string().describe("File path; relative paths resolve from the sandbox's home"),
        content: z.string().describe("The full new contents of the file"),
      }),
      execute: async ({ path, content }) => {
        const sb = await sandbox();
        await sb.fs.uploadFile(Buffer.from(content, "utf-8"), path);
        return { path, bytesWritten: Buffer.byteLength(content, "utf-8") };
      },
    }),

    listFiles: tool({
      description: "List the files and folders in a directory of your sandbox.",
      inputSchema: z.object({
        path: z.string().default(".").describe("Directory path; defaults to the sandbox's home"),
        depth: z.number().int().min(1).max(4).optional().describe("How many levels deep to list (default 1)"),
      }),
      execute: async ({ path, depth }) => {
        const sb = await sandbox();
        const files = await sb.fs.listFiles(path, { depth: depth ?? 1 });
        return {
          path,
          entries: files.slice(0, 500).map((f) => ({
            name: f.name,
            isDir: f.isDir,
            size: f.size,
          })),
        };
      },
    }),

    getMemory: tool({
      description:
        "Read your long-term memory: what you saved from past conversations, including private one-on-one chats. It is already shown in your instructions at the start of each turn, so you only need this to re-check after saving.",
      inputSchema: z.object({}),
      execute: async () => ({ content: await readBotMemory(await sandbox()) }),
    }),

    setMemory: tool({
      description:
        "Save your long-term memory, replacing all of it with `content`. Pass the complete updated notes (keep what is still true, change what is outdated, add what is new), not just the new fact.",
      inputSchema: z.object({
        content: z.string().max(20_000).describe("The full new contents of your memory, as short Markdown notes"),
      }),
      execute: async ({ content }) => {
        await writeBotMemory(await sandbox(), content);
        return { saved: true, chars: content.length };
      },
    }),

    mouseClick: tool({
      description:
        "Click the mouse at screen coordinates (x, y) in pixels, measured from the top-left of the screen as shown by viewScreen.",
      inputSchema: z.object({
        x: z.number().int().min(0),
        y: z.number().int().min(0),
        button: z.enum(["left", "right", "middle"]).default("left"),
        double: z.boolean().default(false).describe("Double-click instead of a single click"),
      }),
      execute: async ({ x, y, button, double }) => {
        const sb = await desktop();
        await sb.computerUse.mouse.click(x, y, button, double);
        return `${double ? "Double-clicked" : "Clicked"} ${button} at (${x}, ${y})`;
      },
    }),

    mouseMove: tool({
      description: "Move the mouse cursor to screen coordinates (x, y) in pixels without clicking.",
      inputSchema: z.object({ x: z.number().int().min(0), y: z.number().int().min(0) }),
      execute: async ({ x, y }) => {
        const sb = await desktop();
        await sb.computerUse.mouse.move(x, y);
        return `Moved the mouse to (${x}, ${y})`;
      },
    }),

    mouseScroll: tool({
      description: "Scroll the mouse wheel at screen coordinates (x, y).",
      inputSchema: z.object({
        x: z.number().int().min(0),
        y: z.number().int().min(0),
        direction: z.enum(["up", "down", "left", "right"]),
        amount: z.number().int().min(1).max(30).default(3).describe("Wheel notches to scroll"),
      }),
      execute: async ({ x, y, direction, amount }) => {
        const sb = await desktop();
        await sb.computerUse.mouse.scroll(x, y, direction, amount);
        return `Scrolled ${direction} by ${amount} at (${x}, ${y})`;
      },
    }),

    keyboardType: tool({
      description: "Type text with the keyboard into whatever currently has focus.",
      inputSchema: z.object({ text: z.string().describe("The text to type") }),
      execute: async ({ text }) => {
        const sb = await desktop();
        await sb.computerUse.keyboard.type(text);
        return `Typed ${text.length} characters`;
      },
    }),

    keyboardPress: tool({
      description:
        "Press a single key, optionally with modifiers held, e.g. key `enter`, or key `c` with modifiers [`ctrl`].",
      inputSchema: z.object({
        key: z.string().describe("Key name such as enter, escape, tab, a, 1, f5"),
        modifiers: z.array(modifierSchema).default([]),
      }),
      execute: async ({ key, modifiers }) => {
        const sb = await desktop();
        await sb.computerUse.keyboard.press(key, modifiers);
        return `Pressed ${[...modifiers, key].join("+")}`;
      },
    }),

    viewScreen: tool({
      description:
        "Take a screenshot to look at the screen yourself. Use it before acting and after each action to check the result. The user does not see this screenshot.",
      inputSchema: z.object({}),
      execute: async () => captureScreen(),
      toModelOutput: ({ output }) => imageContent(output),
    }),

    showScreen: tool({
      description:
        "Take a screenshot and show it to the user in the chat. Use it when the user asks what is on the screen or wants to see it.",
      inputSchema: z.object({
        caption: z.string().optional().describe("Short caption describing what the screenshot shows"),
      }),
      execute: async ({ caption }) => ({ ...(await captureScreen()), caption }),
      toModelOutput: ({ output }) => imageContent(output),
    }),
  };
  return meterTools(tools, meter);
};

// The full tool set type, shared by the agent config and the chat UI's typed message parts.
export type SandboxTools = ReturnType<typeof createSandboxTools>;
