"use client";

import { useChat } from "@ai-sdk/react";
import { useLoadTranscript, useTriggerChatTransport } from "@trigger.dev/sdk/chat/react";
import type { TriggerChatTransport } from "@trigger.dev/sdk/chat";
import { getToolName, isToolUIPart, type UIMessage } from "ai";
import { BotIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import {
  Conversation,
  ConversationContent,
  ConversationScrollButton,
} from "@/components/ai-elements/conversation";
import {
  Message,
  MessageContent,
  MessageResponse,
} from "@/components/ai-elements/message";
import {
  PromptInput,
  PromptInputBody,
  PromptInputFooter,
  PromptInputSelect,
  PromptInputSelectContent,
  PromptInputSelectItem,
  PromptInputSelectTrigger,
  PromptInputSelectValue,
  PromptInputSubmit,
  PromptInputTextarea,
  PromptInputTools,
} from "@/components/ai-elements/prompt-input";
import { ChatAvatar } from "@/components/chat-avatar";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Spinner } from "@/components/ui/spinner";
import { Trace } from "@/components/ui/trace";
import { useAuth } from "@clerk/nextjs";
import { checkChatAllowed } from "@/actions/usage";
import { useLimitToast, useUpgradeToast } from "@/hooks/use-upgrade-toast";
import { loadTranscript, mintChatAccessToken, startChatSession } from "@/actions/chat";
import type { HandoffResult } from "@/trigger/handoff-tool";
import type { aiChat } from "@/trigger/chat";
import { ScreenshotPreview, ToolCallRow, type ToolPart } from "./tool-call";

// A bot that can answer in this chat.
export interface ChatBot {
  id: string;
  name: string;
  avatar: string;
}

// Metadata the agent stamps on each reply so the UI knows which bot wrote it.
type MessageMeta = { botId?: string };

// Text prefix of the hidden user message that routes a handed-off request to the next bot.
const HANDOFF_PREFIX = "[Handoff]";

// Most bot-to-bot handoffs chained after one user message, so two bots can't bounce a request forever.
const MAX_HANDOFF_CHAIN = 3;

// True for the routing message sent on a handoff; it is context for the next bot, not something to show.
const isHandoffMessage = (message: UIMessage) =>
  message.role === "user" &&
  message.parts.some((p) => p.type === "text" && p.text.startsWith(HANDOFF_PREFIX));

// Finds the completed handoff call in a message, if any.
const findHandoff = (message: UIMessage) => {
  for (const part of message.parts) {
    if (isToolUIPart(part) && getToolName(part) === "handoff" && part.state === "output-available") {
      const output = part.output as HandoffResult | undefined;
      if (output?.ok) return { toolCallId: part.toolCallId, ...output };
    }
  }
  return undefined;
};

// Reads the bot picked for each user message of a chat (index = nth user message), saved in this browser.
const loadPicks = (chatId: string): string[] => {
  try {
    const raw = window.localStorage.getItem(`chat-bot-picks:${chatId}`);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === "string") : [];
  } catch {
    return [];
  }
};

// A message part regrouped for display: text, a run of tool calls, or a shown screenshot.
type Segment =
  | { kind: "text"; text: string }
  | { kind: "tools"; parts: ToolPart[] }
  | { kind: "screen"; part: ToolPart };

// Groups message parts so consecutive tool calls share one Trace; text and screenshots end a run.
const groupParts = (parts: UIMessage["parts"]): Segment[] => {
  const segments: Segment[] = [];
  let run: ToolPart[] = [];
  // Closes the current run of tool calls, if any.
  const flush = () => {
    if (run.length) segments.push({ kind: "tools", parts: run });
    run = [];
  };

  for (const part of parts) {
    if (part.type === "text") {
      flush();
      segments.push({ kind: "text", text: part.text });
    } else if (isToolUIPart(part)) {
      run.push(part);
      // The screenshot sits right under the row that produced it.
      if (getToolName(part) === "showScreen" && part.state === "output-available") {
        flush();
        segments.push({ kind: "screen", part });
      }
    }
  }
  flush();
  return segments;
};

/**
 * @component ChatView
 * @description Loads the saved transcript for one chat id, then renders the live chat once it is ready.
 * @param chatId Chat whose transcript and Trigger session are used.
 * @param kind "group" chats get a picker for which bot answers each message.
 * @param bots Member bots of the chat.
 */
export const ChatView = ({
  chatId,
  kind,
  bots,
}: {
  chatId: string;
  kind: "direct" | "group";
  bots: ChatBot[];
}) => {
  const { has } = useAuth();
  const showUpgradeToast = useUpgradeToast();

  // Free plan: show the upgrade toast and abort before the gated server actions (which also enforce it).
  const requirePaid = () => {
    if (has?.({ plan: "pro" })) return;
    showUpgradeToast();
    throw new Error("Upgrade required");
  };

  const transport = useTriggerChatTransport<typeof aiChat>({
    task: "ai-chat",
    accessToken: ({ chatId }) => {
      requirePaid();
      return mintChatAccessToken(chatId);
    },
    startSession: ({ chatId, clientData }) => {
      requirePaid();
      return startChatSession({ chatId, clientData });
    },
  });
  const { messages, isLoading } = useLoadTranscript(chatId, loadTranscript, { transport });

  if (isLoading) return null;
  return (
    <ChatPanel
      key={chatId}
      chatId={chatId}
      kind={kind}
      bots={bots}
      initialMessages={messages}
      transport={transport}
    />
  );
};

/**
 * @component ChatPanel
 * @description Streaming AI chat: message list plus prompt box, seeded with the saved transcript.
 */
const ChatPanel = ({
  chatId,
  kind,
  bots,
  initialMessages,
  transport,
}: {
  chatId: string;
  kind: "direct" | "group";
  bots: ChatBot[];
  initialMessages: UIMessage[];
  transport: TriggerChatTransport;
}) => {
  const [input, setInput] = useState("");
  // Error toasts shown by the pre-send usage check (upgrade needed / allowance spent).
  const showUpgradeToast = useUpgradeToast();
  const showLimitToast = useLimitToast();
  // Group chats only: the bot that answers the next message (defaults to the first member).
  const [botId, setBotId] = useState(bots[0]?.id ?? "");
  // Bot picked for the nth user message; lets old replies keep their avatar after a reload.
  const [picks, setPicks] = useState<string[]>(() => loadPicks(chatId));
  const { messages, sendMessage, status, stop, error } = useChat({
    id: chatId,
    messages: initialMessages,
    transport,
    resume: initialMessages.length > 0,
    // A finished turn that ended in a handoff starts the next bot's turn (see `continueHandoff`).
    onFinish: ({ message, messages: all, isAbort, isError }) => {
      if (!isAbort && !isError) setTimeout(() => continueHandoffRef.current(message, all), 0);
    },
  });
  // Latest `continueHandoff`, so the onFinish callback above never calls a stale closure.
  const continueHandoffRef = useRef<(message: UIMessage, all: UIMessage[]) => void>(() => {});
  // Sends a user message to one bot (group chats), remembering who was asked for avatar attribution.
  const send = (text: string, targetBotId: string) => {
    if (kind !== "group") return sendMessage({ text });
    // Index = which user message this is; the reply to it belongs to targetBotId.
    const next = [...picks];
    next[messages.filter((m) => m.role === "user").length] = targetBotId;
    setPicks(next);
    window.localStorage.setItem(`chat-bot-picks:${chatId}`, JSON.stringify(next));
    // The bot rides along as transport metadata (so the agent knows who answers) and on the message itself.
    return sendMessage(
      { text, metadata: { botId: targetBotId } satisfies MessageMeta },
      { metadata: { botId: targetBotId } },
    );
  };

  // Handoffs already acted on (or already in the loaded history), so a reload never replays one.
  const handledHandoffs = useRef(new Set(initialMessages.flatMap((m) => findHandoff(m)?.toolCallId ?? [])));

  // After a bot hands off, sends the hidden routing message so the target bot answers next.
  const continueHandoff = (message: UIMessage, all: UIMessage[]) => {
    if (kind !== "group" || message.role !== "assistant") return;
    const handoff = findHandoff(message);
    if (!handoff || handledHandoffs.current.has(handoff.toolCallId)) return;
    handledHandoffs.current.add(handoff.toolCallId);

    // Count handoff messages since the user's last real message to cap bot-to-bot chains.
    const lastUser = all.findLastIndex((m) => m.role === "user" && !isHandoffMessage(m));
    if (all.slice(lastUser + 1).filter(isHandoffMessage).length >= MAX_HANDOFF_CHAIN) return;

    const from = bots.find((b) => b.id === (message.metadata as MessageMeta | undefined)?.botId);
    send(
      `${HANDOFF_PREFIX} ${from?.name ?? "Another bot"} passed the user's last request to you: ${handoff.reason}`,
      handoff.botId,
    );
  };
  useEffect(() => {
    continueHandoffRef.current = continueHandoff;
  });

  // True from sending until the assistant's first streamed part arrives.
  const isWaiting =
    status === "submitted" || (status === "streaming" && messages.at(-1)?.role === "user");

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <Conversation>
        <ConversationContent className="mx-auto w-full max-w-3xl">
          {messages.map((message, index) => {
            // The routing message for a handoff is context for the next bot only.
            if (isHandoffMessage(message)) return null;
            // How many user messages came up to and including this point; the reply answers the last one.
            const userCount = messages.slice(0, index + 1).filter((m) => m.role === "user").length;
            // Group chats only: the bot that wrote this reply. Prefer the id the agent stamped on the
            // reply; fall back to the bot picked on the user message just before it.
            const isGroupReply = kind === "group" && message.role === "assistant";
            const author = isGroupReply
              ? bots.find(
                    (b) =>
                      b.id ===
                      ((message.metadata as MessageMeta | undefined)?.botId ??
                        (messages[index - 1]?.metadata as MessageMeta | undefined)?.botId ??
                        picks[userCount - 1]),
                  )
              : undefined;

            // Group chats only: the bot a user message was addressed to, shown as a badge before the text.
            const addressee =
              kind === "group" && message.role === "user"
                ? bots.find(
                    (b) =>
                      b.id ===
                      ((message.metadata as MessageMeta | undefined)?.botId ?? picks[userCount - 1]),
                  )
                : undefined;

            const segments = groupParts(message.parts);
            // The addressee badge sits inline at the start of the first text, like an @-mention.
            const firstTextIndex = segments.findIndex((seg) => seg.kind === "text");

            const content = (
              <MessageContent>
                {segments.map((segment, i) => {
                  switch (segment.kind) {
                    case "text":
                      if (addressee && i === firstTextIndex) {
                        return (
                          <p key={i} className="whitespace-pre-wrap gap-x-1">
                            <Badge variant="outline" className="mr-2.5 max-w-40 align-middle">
                              <ChatAvatar seed={addressee.avatar} className="size-3.5" />
                              {/* Long names are cut off with an ellipsis inside the badge. */}
                              <span className="truncate">{addressee.name}</span>
                            </Badge> {" "}
                            {segment.text}
                          </p>
                        );
                      }
                      return <MessageResponse key={i}>{segment.text}</MessageResponse>;
                    // One Trace per run of consecutive tool calls.
                    case "tools":
                      return (
                        <Trace key={i}>
                          {segment.parts.map((part) => (
                            <ToolCallRow key={part.toolCallId} part={part} />
                          ))}
                        </Trace>
                      );
                    case "screen":
                      return <ScreenshotPreview key={i} part={segment.part} />;
                  }
                })}
              </MessageContent>
            );

            return (
              <Message key={message.id} from={message.role}>
                {isGroupReply ? (
                  <div className="flex items-start gap-3">
                    {/* Replies from before authors were recorded get a neutral placeholder. */}
                    {author ? (
                      <ChatAvatar seed={author.avatar} className="mt-0.5 size-7" />
                    ) : (
                      <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground">
                        <BotIcon className="size-4" />
                      </span>
                    )}
                    <div className="flex min-w-0 flex-col gap-1">
                      {/* <span className="text-xs font-medium text-muted-foreground">
                        {author?.name ?? "Bot"}
                      </span> */}
                      {content}
                    </div>
                  </div>
                ) : (
                  content
                )}
              </Message>
            );
          })}
          {isWaiting && (
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Spinner /> Thinking…
            </div>
          )}
          {/* A failed turn (agent run crashed, session error) is shown instead of hanging silently. */}
          {error && (
            <Alert variant="destructive">
              <AlertDescription>
                {error.message || "Something went wrong. Please try again."}
              </AlertDescription>
            </Alert>
          )}
        </ConversationContent>
        <ConversationScrollButton />
      </Conversation>
      {/* Same max width and horizontal padding as ConversationContent so both columns line up. */}
      <div className="mx-auto w-full max-w-3xl px-4 pb-4">
        <PromptInput
          onSubmit={async ({ text }) => {
            if (!text.trim()) return;
            // Pre-flight usage check: a toast beats a failed agent run once the plan or allowance is spent.
            const allowed = await checkChatAllowed();
            if (!allowed.ok) {
              if (allowed.upgradeRequired) showUpgradeToast();
              else showLimitToast(allowed.error);
              return;
            }
            send(text, botId);
            setInput("");
          }}
        >
          <PromptInputBody>
            <PromptInputTextarea
              value={input}
              onChange={(e) => setInput(e.currentTarget.value)}
            />
          </PromptInputBody>
          <PromptInputFooter className="justify-between">
            {kind === "group" ? (
              <PromptInputTools>
                <PromptInputSelect
                  value={botId}
                  onValueChange={(value) => value && setBotId(String(value))}
                >
                  <PromptInputSelectTrigger aria-label="Bot to talk to">
                    <PromptInputSelectValue>
                      {(value: string) => {
                        const bot = bots.find((b) => b.id === value);
                        return bot ? (
                          <span className="flex items-center gap-2">
                            <ChatAvatar seed={bot.avatar} className="size-5" />
                            {bot.name}
                          </span>
                        ) : null;
                      }}
                    </PromptInputSelectValue>
                  </PromptInputSelectTrigger>
                  <PromptInputSelectContent>
                    {bots.map((bot) => (
                      <PromptInputSelectItem key={bot.id} value={bot.id}>
                        <ChatAvatar seed={bot.avatar} className="size-5" />
                        {bot.name}
                      </PromptInputSelectItem>
                    ))}
                  </PromptInputSelectContent>
                </PromptInputSelect>
              </PromptInputTools>
            ) : (
              <span />
            )}
            <PromptInputSubmit
              status={status}
              onStop={stop}
              disabled={!input.trim() && status === "ready"}
            />
          </PromptInputFooter>
        </PromptInput>
      </div>
    </div>
  );
};
