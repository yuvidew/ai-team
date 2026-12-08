"use client";

import { MonitorIcon } from "lucide-react";

import { ChatAvatar } from "@/components/chat-avatar";
import { Button } from "@/components/ui/button";
import { useChatPanel } from "@/features/chats/_components/chat-panel";
import { BotDialog } from "@/features/home/_components/bot-dialog";
import type { ChatDetail } from "@/features/chats/queries";

/**
 * @component ChatHeader
 * @description Top bar of a chat: the bot's avatar and name on the left (a button that opens the bot's edit dialog), a desktop button on the right that toggles the right-hand resizable panel.
 * @param chat The loaded chat; its first member bot is the one edited.
 */
export const ChatHeader = ({ chat }: { chat: ChatDetail }) => {
  const { toggle } = useChatPanel();

  return (
    <header className="flex h-12 shrink-0 items-center justify-between border-b px-4">
      <BotDialog
        bot={chat.bot}
        trigger={
          <Button variant="ghost" className="h-auto gap-2 px-2 py-1">
            <ChatAvatar seed={chat.avatar} />
            <span className="truncate text-sm font-medium">{chat.name}</span>
          </Button>
        }
      />
      <Button variant="ghost" size="icon" aria-label="Toggle desktop panel" onClick={toggle}>
        <MonitorIcon />
      </Button>
    </header>
  );
};
