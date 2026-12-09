import { notFound } from "next/navigation";
import { Suspense } from "react";

import {
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
} from "@/components/ui/resizable";
import {
  ChatPanelProvider,
  ChatSidePanel,
} from "@/features/chats/_components/chat-panel";
import { DesktopProvider } from "@/features/chats/_components/desktop";
import { ChatView } from "@/features/chats/_components/chat-view";
import { ChatHeader } from "@/features/chats/_components/chat-header";
import { getChat } from "@/features/chats/queries";
import { getUserBots } from "@/queries/bots";

/**
 * @component Chat
 * @description Awaits the dynamic route params (runtime data), loads the signed-in user's chat and renders its header and the streaming AI chat; 404s when the chat is missing or not theirs.
 */
const Chat = async ({ params }: { params: Promise<{ chatId: string }> }) => {
  const { chatId } = await params;
  const [chat, allBots] = await Promise.all([getChat(chatId), getUserBots()]);

  if (!chat) notFound();

  return (
    <ChatPanelProvider>
      <DesktopProvider chatId={chat.id} name={chat.name}>
        <ResizablePanelGroup orientation="horizontal" className="h-svh">
          <ResizablePanel minSize="30%">
            <div className="flex h-full min-w-0 flex-col">
              <ChatHeader chat={chat} allBots={allBots} />
              <ChatView chatId={chat.id} kind={chat.kind} bots={chat.bots} />
            </div>
          </ResizablePanel>
          {/* Only direct chats have a sandbox desktop to show. */}
          {chat.kind === "direct" && (
            <>
              <ResizableHandle />
              <ChatSidePanel />
            </>
          )}
        </ResizablePanelGroup>
      </DesktopProvider>
    </ChatPanelProvider>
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
