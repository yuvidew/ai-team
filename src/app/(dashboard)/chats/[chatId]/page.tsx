import { notFound } from "next/navigation";
import { Suspense } from "react";

import { ChatView } from "@/features/chats/_components/chat-view";
import { ChatHeader } from "@/features/chats/_components/chat-header";
import { getChat } from "@/features/chats/queries";

/**
 * @component Chat
 * @description Awaits the dynamic route params (runtime data), loads the signed-in user's chat and renders its header and the streaming AI chat; 404s when the chat is missing or not theirs.
 */
const Chat = async ({ params }: { params: Promise<{ chatId: string }> }) => {
  const { chatId } = await params;
  const chat = await getChat(chatId);

  if (!chat) notFound();

  return (
    <div className="flex h-svh flex-col">
      <ChatHeader chat={chat} />
      <ChatView chatId={chat.id} />
    </div>
  );
};

/**
 * @component ChatPage
 * @description /chats/[chatId] page: params and auth are read in a Suspense-wrapped child so the shell can prerender.
 */
const ChatPage = ({ params }: { params: Promise<{ chatId: string }> }) => {
  return (
    <Suspense>
      <Chat params={params} />
    </Suspense>
  );
};

export default ChatPage;
