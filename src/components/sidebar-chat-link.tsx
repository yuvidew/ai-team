"use client";

import Link from "next/link";
import { useParams } from "next/navigation";

import { SidebarMenuButton } from "@/components/ui/sidebar";

/**
 * @component SidebarChatLink
 * @description Sidebar menu button linking to a chat; highlights itself when its chat is the one open in the URL (/chats/[chatId]). Client component because the active chat comes from the route params, which the server-rendered list cannot see.
 */
export const SidebarChatLink = ({
  chatId,
  name,
  children,
}: {
  chatId: string;
  name: string;
  children: React.ReactNode;
}) => {
  const params = useParams<{ chatId?: string }>();

  return (
    <SidebarMenuButton
      size="lg"
      tooltip={name}
      isActive={params.chatId === chatId}
      render={<Link href={`/chats/${chatId}`} />}
    >
      {children}
    </SidebarMenuButton>
  );
};
