"use client";

import { MonitorIcon } from "lucide-react";

import { GroupChatAvatar } from "@/components/group-chat-avatar";
import { Button } from "@/components/ui/button";
import { useChatPanel } from "@/features/chats/_components/chat-panel";
import { BotDialog } from "@/features/home/_components/bot-dialog";
import { GroupChatDialog, type GroupChatBot } from "@/features/home/_components/group-chat-dialog";
import type { ChatDetail } from "@/features/chats/queries";

/**
 * @component ChatHeader
 * @description Top bar of a chat: the bot's avatar and name on the left (a button that opens the bot's edit dialog), a desktop button on the right (direct chats only) that toggles the right-hand resizable panel.
 * @param chat The loaded chat; a direct chat's bot is the one edited. Group chats open the group edit dialog instead and have no desktop button.
 * @param allBots The user's bots, for adding members in the group edit dialog.
 */
export const ChatHeader = ({ chat, allBots }: { chat: ChatDetail; allBots: GroupChatBot[] }) => {
  const { toggle } = useChatPanel();

  return (
    <header className="flex h-12 shrink-0 items-center justify-between border-b px-4">
      {chat.kind === "direct" ? (
        <BotDialog
          bot={chat.bots[0]}
          trigger={
            <Button variant="ghost" className="h-auto gap-2 px-2 py-1">
              <GroupChatAvatar seeds={chat.avatars} />
              <span className="truncate text-sm font-medium">{chat.name}</span>
            </Button>
          }
        />
      ) : (
        <GroupChatDialog
          bots={allBots}
          group={{ id: chat.id, name: chat.name, botIds: chat.bots.map((b) => b.id) }}
          trigger={
            <Button variant="ghost" className="h-auto gap-2 px-2 py-1">
              <GroupChatAvatar seeds={chat.avatars} />
              <span className="truncate text-sm font-medium">{chat.name}</span>
            </Button>
          }
        />
      )}
      {/* Group chats have no single sandbox, so no desktop panel. */}
      {chat.kind === "direct" && (
        <Button variant="ghost" size="icon" aria-label="Toggle desktop panel" onClick={toggle}>
          <MonitorIcon />
        </Button>
      )}
    </header>
  );
};
