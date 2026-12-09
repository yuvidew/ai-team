import { getToolName, type DynamicToolUIPart, type ToolUIPart } from "ai";
import {
  ArrowRightLeftIcon,
  BrainIcon,
  EyeIcon,
  FilePenIcon,
  FileTextIcon,
  FolderOpenIcon,
  KeyboardIcon,
  MonitorIcon,
  MouseIcon,
  MousePointer2Icon,
  MousePointerClickIcon,
  TerminalIcon,
  WrenchIcon,
} from "lucide-react";
import type { ReactNode } from "react";

import {
  CodeBlock,
  CodeBlockContent,
} from "@/components/ui/code-block";
import {
  TraceCollapsible,
  TraceCollapsibleContent,
  TraceCollapsibleTrigger,
  TraceIcon,
  TraceLine,
  TraceTitle,
} from "@/components/ui/trace";
import type { ScreenImage } from "@/trigger/sandbox-tools";

// Any tool part a message can carry (static `tool-<name>` or dynamic).
export type ToolPart = ToolUIPart | DynamicToolUIPart;

type Status = "running" | "error" | undefined;

// How one tool is shown: icon plus a title per state, derived from the call's input.
type ToolMeta = {
  icon: ReactNode;
  running: (input: Record<string, unknown>) => string;
  done: (input: Record<string, unknown>) => string;
  failed: (input: Record<string, unknown>) => string;
};

// Shortens long values (commands, paths, typed text) so a title stays on one line.
const clip = (value: unknown, max = 60) => {
  const text = String(value ?? "");
  return text.length > max ? `${text.slice(0, max)}…` : text;
};

// Formats an (x, y) pair from a tool input for titles.
const at = (i: Record<string, unknown>) => `(${String(i.x)}, ${String(i.y)})`;

// Per-tool display metadata, keyed by the tool name in `createSandboxTools`.
const TOOL_META: Record<string, ToolMeta> = {
  bash: {
    icon: <TerminalIcon />,
    running: (i) => `Running ${clip(i.command)}`,
    done: (i) => `Ran ${clip(i.command)}`,
    failed: (i) => `Failed to run ${clip(i.command)}`,
  },
  readFile: {
    icon: <FileTextIcon />,
    running: (i) => `Reading ${clip(i.path)}`,
    done: (i) => `Read ${clip(i.path)}`,
    failed: (i) => `Failed to read ${clip(i.path)}`,
  },
  writeFile: {
    icon: <FilePenIcon />,
    running: (i) => `Writing ${clip(i.path)}`,
    done: (i) => `Wrote ${clip(i.path)}`,
    failed: (i) => `Failed to write ${clip(i.path)}`,
  },
  listFiles: {
    icon: <FolderOpenIcon />,
    running: (i) => `Listing ${clip(i.path ?? ".")}`,
    done: (i) => `Listed ${clip(i.path ?? ".")}`,
    failed: (i) => `Failed to list ${clip(i.path ?? ".")}`,
  },
  getMemory: {
    icon: <BrainIcon />,
    running: () => "Checking memory",
    done: () => "Checked memory",
    failed: () => "Failed to read memory",
  },
  setMemory: {
    icon: <BrainIcon />,
    running: () => "Saving to memory",
    done: () => "Saved to memory",
    failed: () => "Failed to save memory",
  },
  mouseClick: {
    icon: <MousePointerClickIcon />,
    running: (i) => `Clicking at ${at(i)}`,
    done: (i) => `Clicked at ${at(i)}`,
    failed: (i) => `Failed to click at ${at(i)}`,
  },
  mouseMove: {
    icon: <MousePointer2Icon />,
    running: (i) => `Moving the mouse to ${at(i)}`,
    done: (i) => `Moved the mouse to ${at(i)}`,
    failed: (i) => `Failed to move the mouse to ${at(i)}`,
  },
  mouseScroll: {
    icon: <MouseIcon />,
    running: (i) => `Scrolling ${String(i.direction)}`,
    done: (i) => `Scrolled ${String(i.direction)}`,
    failed: (i) => `Failed to scroll ${String(i.direction)}`,
  },
  keyboardType: {
    icon: <KeyboardIcon />,
    running: (i) => `Typing ${clip(i.text, 40)}`,
    done: (i) => `Typed ${clip(i.text, 40)}`,
    failed: () => "Failed to type",
  },
  keyboardPress: {
    icon: <KeyboardIcon />,
    running: (i) => `Pressing ${clip(i.key, 20)}`,
    done: (i) => `Pressed ${clip(i.key, 20)}`,
    failed: (i) => `Failed to press ${clip(i.key, 20)}`,
  },
  // viewScreen is the agent looking for itself: the row is shown, the screenshot never is.
  viewScreen: {
    icon: <EyeIcon />,
    running: () => "Looking at the screen",
    done: () => "Looked at the screen",
    failed: () => "Failed to look at the screen",
  },
  // Group chats only: the bot passes the request to another member.
  handoff: {
    icon: <ArrowRightLeftIcon />,
    running: (i) => `Handing off to ${clip(i.bot)}`,
    done: (i) => `Handed off to ${clip(i.bot)}`,
    failed: (i) => `Failed to hand off to ${clip(i.bot)}`,
  },
  showScreen: {
    icon: <MonitorIcon />,
    running: () => "Capturing the screen",
    done: () => "Showed the screen",
    failed: () => "Failed to capture the screen",
  },
};

// Fallback for tools without an entry above, so a new tool still renders sensibly.
const fallbackMeta = (name: string): ToolMeta => ({
  icon: <WrenchIcon />,
  running: () => `Running ${name}`,
  done: () => `Ran ${name}`,
  failed: () => `Failed to run ${name}`,
});

// Turns a tool's result into text for the expandable details; undefined means nothing to expand.
const describeOutput = (name: string, output: unknown): string | undefined => {
  if (output == null) return undefined;
  const o = output as Record<string, unknown>;
  switch (name) {
    case "bash":
      return `exit code ${String(o.exitCode)}\n${String(o.output ?? "")}`.trimEnd();
    case "readFile":
      return String(o.content ?? "");
    case "writeFile":
      return `${String(o.bytesWritten)} bytes written to ${String(o.path)}`;
    case "listFiles": {
      const entries = (o.entries ?? []) as { name: string; isDir: boolean }[];
      return entries.length
        ? entries.map((e) => (e.isDir ? `${e.name}/` : e.name)).join("\n")
        : "(empty)";
    }
    case "getMemory":
      return String(o.content || "(empty)");
    case "setMemory":
      return String(o.chars) + " characters saved";
    case "handoff":
      return o.ok === false ? String(o.error) : String(o.reason ?? "");
    // Screen captures and simple input actions have no text worth expanding.
    default:
      return undefined;
  }
};

/**
 * @component ToolCallRow
 * @description One tool call as a Trace row: a plain line while it runs or when it has nothing to show,
 * and an expandable line with the output (or error) once there is something to open.
 * @param part The AI SDK tool part (`tool-<name>`) from a message.
 */
export const ToolCallRow = ({ part }: { part: ToolPart }) => {
  const name = getToolName(part);
  const meta = TOOL_META[name] ?? fallbackMeta(name);
  const input = (part.input ?? {}) as Record<string, unknown>;

  const failed = part.state === "output-error" || part.state === "output-denied";
  const done = part.state === "output-available";
  const status: Status = failed ? "error" : done ? undefined : "running";
  const title = failed ? meta.failed(input) : done ? meta.done(input) : meta.running(input);

  const line = (
    <TraceLine status={status}>
      <TraceIcon>{meta.icon}</TraceIcon>
      <TraceTitle>{title}</TraceTitle>
    </TraceLine>
  );

  const details = failed
    ? (part.errorText ?? "The tool call failed")
    : done
      ? describeOutput(name, part.output)
      : undefined;
  if (details === undefined) return line;

  return (
    <TraceCollapsible>
      <TraceCollapsibleTrigger>{line}</TraceCollapsibleTrigger>
      <TraceCollapsibleContent>
        <CodeBlock size="sm" variant={failed ? "destructive" : "default"}>
          <CodeBlockContent wrap className="max-h-64">
            {details}
          </CodeBlockContent>
        </CodeBlock>
      </TraceCollapsibleContent>
    </TraceCollapsible>
  );
};

/**
 * @component ScreenshotPreview
 * @description Renders the screenshot returned by the `showScreen` tool, with its optional caption.
 * @param part A completed `tool-showScreen` part whose output is a `ScreenImage`.
 */
export const ScreenshotPreview = ({ part }: { part: ToolPart }) => {
  const output = part.output as (ScreenImage & { caption?: string }) | undefined;
  if (part.state !== "output-available" || !output?.image) return null;

  return (
    <figure className="flex w-full flex-col gap-2">
      {/* Base64 data URI from the tool result, so next/image has nothing to optimize. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={`data:${output.mediaType};base64,${output.image}`}
        alt={output.caption ?? "Screenshot of the agent's screen"}
        className="w-full rounded-lg border"
      />
      {output.caption ? (
        <figcaption className="text-xs text-muted-foreground">{output.caption}</figcaption>
      ) : null}
    </figure>
  );
};
