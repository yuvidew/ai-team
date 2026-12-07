"use client";

import { SearchIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { ChatAvatar } from "@/components/chat-avatar";
import { Button } from "@/components/ui/button";
import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Kbd, KbdGroup } from "@/components/ui/kbd";
import type { SidebarChat } from "@/queries/bots";

export interface ChatSearchProps {
  chats: SidebarChat[];
}

/**
 * @component ChatSearch
 * @description Input-styled search button that opens a command dialog listing the user's chats. Also opens with Cmd/Ctrl + K.
 * @param chats The signed-in user's chats (each already resolved to its first bot's avatar).
 */
export const ChatSearch = ({ chats }: ChatSearchProps) => {
  const router = useRouter();
  const [open, setOpen] = useState(false);

  // Toggles the dialog on Cmd/Ctrl + K from anywhere in the app.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() === "k" && (event.metaKey || event.ctrlKey)) {
        event.preventDefault();
        setOpen((prev) => !prev);
      }
    };

    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, []);

  // Opens the chosen chat and closes the dialog.
  const handleSelect = (chatId: string) => {
    setOpen(false);
    router.push(`/chats/${chatId}`);
  };

  return (
    <>
      {/* Input's default classes on an outline Button, so the Button's own hover effect is kept. */}
      <Button
        variant="outline"
        onClick={() => setOpen(true)}
        className="h-8 w-full min-w-0 justify-start rounded-lg border-input bg-transparent px-2.5 py-1 text-base font-normal text-muted-foreground transition-colors md:text-sm dark:bg-input/30"
      >
        <SearchIcon data-icon="inline-start" />
        Search
        <KbdGroup className="ml-auto">
          <Kbd>⌘</Kbd>
          <Kbd>K</Kbd>
        </KbdGroup>
      </Button>

      <CommandDialog
        open={open}
        onOpenChange={setOpen}
        title="Search chats"
        description="Find a chat by bot name or last message."
      >
        {/* CommandDialog doesn't render the cmdk root itself; inputs and items need it for context. */}
        <Command>
          <CommandInput placeholder="Search chats..." />
          <CommandList>
            <CommandEmpty>No chats found.</CommandEmpty>
            <CommandGroup heading="Chats">
              {chats.map((chat) => (
                <CommandItem
                  key={chat.id}
                  value={chat.id}
                  keywords={[chat.name, chat.lastMessagePreview ?? ""]}
                  onSelect={() => handleSelect(chat.id)}
                >
                  <ChatAvatar seed={chat.avatar} />
                  {chat.name}
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </CommandDialog>
    </>
  );
};
