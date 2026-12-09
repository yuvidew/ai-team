"use client";

import { useChat } from "@ai-sdk/react";
import { useLoadTranscript, useTriggerChatTransport } from "@trigger.dev/sdk/chat/react";
import type { TriggerChatTransport } from "@trigger.dev/sdk/chat";
import { getToolName, isToolUIPart, type UIMessage } from "ai";
import { useState } from "react";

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
import { Spinner } from "@/components/ui/spinner";
import { Trace } from "@/components/ui/trace";
import { loadTranscript, mintChatAccessToken, startChatSession } from "@/actions/chat";
import type { aiChat } from "@/trigger/chat";
import { ScreenshotPreview, ToolCallRow, type ToolPart } from "./tool-call";

// A bot that can answer in this chat.
export interface ChatBot {
  id: string;
  name: string;
  avatar: string;
}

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
  const transport = useTriggerChatTransport<typeof aiChat>({
    task: "ai-chat",
    accessToken: ({ chatId }) => mintChatAccessToken(chatId),
    startSession: ({ chatId, clientData }) => startChatSession({ chatId, clientData }),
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
  // Group chats only: the bot that answers the next message (defaults to the first member).
  const [botId, setBotId] = useState(bots[0]?.id ?? "");
  const { messages, sendMessage, status, stop, error } = useChat({
    id: chatId,
    messages: initialMessages,
    transport,
    resume: initialMessages.length > 0,
  });
  // True from sending until the assistant's first streamed part arrives.
  const isWaiting =
    status === "submitted" || (status === "streaming" && messages.at(-1)?.role === "user");

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <Conversation>
        <ConversationContent className="mx-auto w-full max-w-3xl">
          {messages.map((message) => (
            <Message key={message.id} from={message.role}>
              <MessageContent>
                {groupParts(message.parts).map((segment, i) => {
                  switch (segment.kind) {
                    case "text":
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
            </Message>
          ))}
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
          onSubmit={({ text }) => {
            if (!text.trim()) return;
            // In group chats the chosen bot rides along as per-message transport metadata.
            sendMessage({ text }, kind === "group" ? { metadata: { botId } } : undefined);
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
