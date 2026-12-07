import { ChatSearch } from "@/components/chat-search";
import { getUserChats } from "@/queries/bots";

/**
 * @component SidebarChatSearch
 * @description Server wrapper that loads the user's chats and hands them to the client-side search dialog.
 */
export const SidebarChatSearch = async () => {
  const chats = await getUserChats();

  return <ChatSearch chats={chats} />;
};
