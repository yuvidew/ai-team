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
  PromptInputSubmit,
  PromptInputTextarea,
} from "@/components/ai-elements/prompt-input";
import { Trace } from "@/components/ui/trace";
import { loadTranscript, mintChatAccessToken, startChatSession } from "@/actions/chat";
import type { aiChat } from "@/trigger/chat";
import { ScreenshotPreview, ToolCallRow, type ToolPart } from "./tool-call";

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
 */
export const ChatView = ({ chatId }: { chatId: string }) => {
  const transport = useTriggerChatTransport<typeof aiChat>({
    task: "ai-chat",
    accessToken: ({ chatId }) => mintChatAccessToken(chatId),
    startSession: ({ chatId, clientData }) => startChatSession({ chatId, clientData }),
  });
  const { messages, isLoading } = useLoadTranscript(chatId, loadTranscript, { transport });

  if (isLoading) return null;
  return <ChatPanel key={chatId} chatId={chatId} initialMessages={messages} transport={transport} />;
};

/**
 * @component ChatPanel
 * @description Streaming AI chat: message list plus prompt box, seeded with the saved transcript.
 */
const ChatPanel = ({
  chatId,
  initialMessages,
  transport,
}: {
  chatId: string;
  initialMessages: UIMessage[];
  transport: TriggerChatTransport;
}) => {
  const [input, setInput] = useState("");
  const { messages, sendMessage, status, stop } = useChat({
    id: chatId,
    messages: initialMessages,
    transport,
    resume: initialMessages.length > 0,
  });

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
        </ConversationContent>
        <ConversationScrollButton />
      </Conversation>
      {/* Same max width and horizontal padding as ConversationContent so both columns line up. */}
      <div className="mx-auto w-full max-w-3xl px-4 pb-4">
        <PromptInput
          onSubmit={({ text }) => {
            if (!text.trim()) return;
            sendMessage({ text });
            setInput("");
          }}
        >
          <PromptInputBody>
            <PromptInputTextarea
              value={input}
              onChange={(e) => setInput(e.currentTarget.value)}
            />
          </PromptInputBody>
          <PromptInputFooter className="justify-end">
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
