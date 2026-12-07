import { formatDistanceToNowStrict } from "date-fns";

import { ChatAvatar } from "@/components/chat-avatar";
import { SidebarChatLink } from "@/components/sidebar-chat-link";
import {
  SidebarGroup,
  SidebarGroupContent,
  SidebarMenu,
  SidebarMenuItem,
} from "@/components/ui/sidebar";
import { getUserChats } from "@/queries/bots";

/**
 * @component SidebarChatList
 * @description Server component listing the signed-in user's chats as sidebar menu items: bot avatar, name, relative time and last message preview.
 */
export const SidebarChatList = async () => {
  const chats = await getUserChats();

  if (chats.length === 0) return null;

  return (
    <SidebarGroup>
      <SidebarGroupContent>
        <SidebarMenu>
          {chats.map((chat) => (
            <SidebarMenuItem key={chat.id}>
              <SidebarChatLink chatId={chat.id} name={chat.name}>
                <ChatAvatar seed={chat.avatar} />
                <div className="grid flex-1 text-left text-sm leading-tight group-data-[collapsible=icon]:hidden">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate font-medium">{chat.name}</span>
                    <span className="shrink-0 text-xs text-muted-foreground">
                      {formatDistanceToNowStrict(chat.lastMessageAt)}
                    </span>
                  </div>
                  {chat.lastMessagePreview && (
                    <span className="truncate text-xs text-muted-foreground">
                      {chat.lastMessagePreview}
                    </span>
                  )}
                </div>
              </SidebarChatLink>
            </SidebarMenuItem>
          ))}
        </SidebarMenu>
      </SidebarGroupContent>
    </SidebarGroup>
  );
};
