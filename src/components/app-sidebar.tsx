"use client";

import { PlusIcon, UsersIcon } from "lucide-react";
import { useState } from "react";

import { NavUser } from "@/components/nav-user";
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

/**
 * @component AppSidebar
 * @description Application sidebar. The header has a plus menu (new bot / group chat) and a chat search button; the footer shows the signed-in user via NavUser. Collapses to an icon rail (every section stays visible as a 32px button).
 */
export interface AppSidebarProps {
  // Server-rendered search button, shown in the header below the create menu.
  search?: React.ReactNode;
  // Server-rendered chat list for the sidebar content.
  children?: React.ReactNode;
}

export const AppSidebar = ({ search, children }: AppSidebarProps) => {
  // Dialog state lives here so it survives the dropdown closing and unmounting its items.
  const [botDialogOpen, setBotDialogOpen] = useState(false);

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
                <DropdownMenuItem onClick={() => setBotDialogOpen(true)}>
                  <PlusIcon />
                  Create new bot
                </DropdownMenuItem>
                {/* Group chat is not wired up yet; intentionally opens nothing. */}
                <DropdownMenuItem>
                  <UsersIcon />
                  Create group chat
                </DropdownMenuItem>
              </DropdownMenuGroup>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
        {search}
        <BotDialog open={botDialogOpen} onOpenChange={setBotDialogOpen} />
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
