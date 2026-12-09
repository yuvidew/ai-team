"use client";

import { useAuth } from "@clerk/nextjs";
import { PlusIcon, UsersIcon } from "lucide-react";
import { useState } from "react";

import { NavUser } from "@/components/nav-user";
import { useUpgradeToast } from "@/hooks/use-upgrade-toast";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuItem,
  SidebarRail,
} from "@/components/ui/sidebar";
import { BotDialog } from "@/features/home/_components/bot-dialog";
import {
  GroupChatDialog,
  type GroupChatBot,
} from "@/features/home/_components/group-chat-dialog";

/**
 * @component AppSidebar
 * @description Application sidebar. The header has a plus menu (new bot / group chat) and a chat search button; the footer shows the signed-in user via NavUser. Collapses to an icon rail (every section stays visible as a 32px button).
 */
export interface AppSidebarProps {
  // Server-rendered search button, shown in the header below the create menu.
  search?: React.ReactNode;
  // Server-rendered chat list for the sidebar content.
  children?: React.ReactNode;
  // The user's bots, offered in the group chat dialog.
  bots: GroupChatBot[];
}

export const AppSidebar = ({ search, children, bots }: AppSidebarProps) => {
  // Dialog state lives here so it survives the dropdown closing and unmounting its items.
  const [botDialogOpen, setBotDialogOpen] = useState(false);
  const [groupDialogOpen, setGroupDialogOpen] = useState(false);
  const { has } = useAuth();
  const showUpgradeToast = useUpgradeToast();

  // Free plan: show the upgrade toast instead of opening the create dialogs.
  const openIfPaid = (open: () => void) => {
    if (has?.({ plan: "pro" })) open();
    else showUpgradeToast();
  };

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader className="flex flex-col gap-2">
        <div className="flex justify-end group-data-[collapsible=icon]:justify-center">
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button variant="ghost" size="icon" aria-label="Create" />
              }
            >
              <PlusIcon />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-48">
              <DropdownMenuGroup>
                <DropdownMenuItem onClick={() => openIfPaid(() => setBotDialogOpen(true))}>
                  <PlusIcon />
                  Create new bot
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => openIfPaid(() => setGroupDialogOpen(true))}>
                  <UsersIcon />
                  Create group chat
                </DropdownMenuItem>
              </DropdownMenuGroup>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
        {search}
        <BotDialog open={botDialogOpen} onOpenChange={setBotDialogOpen} />
        <GroupChatDialog bots={bots} open={groupDialogOpen} onOpenChange={setGroupDialogOpen} />
      </SidebarHeader>

      {/* Server-rendered chat list is passed in as children from the layout. */}
      <SidebarContent>{children}</SidebarContent>

      <SidebarFooter>
        <SidebarMenu>
          <SidebarMenuItem>
            <NavUser />
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>

      {/* Drag/click strip on the sidebar edge that toggles collapsed icon mode. */}
      <SidebarRail />
    </Sidebar>
  );
};
