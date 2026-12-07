import { notFound } from "next/navigation";
import { Suspense } from "react";

import { ChatHeader } from "@/features/chats/_components/chat-header";
import { getChat } from "@/features/chats/queries";

/**
 * @component Chat
 * @description Awaits the dynamic route params (runtime data), loads the signed-in user's chat and renders its header; 404s when the chat is missing or not theirs.
 */
const Chat = async ({ params }: { params: Promise<{ chatId: string }> }) => {
  const { chatId } = await params;
  const chat = await getChat(chatId);

  if (!chat) notFound();

  return <ChatHeader chat={chat} />;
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
