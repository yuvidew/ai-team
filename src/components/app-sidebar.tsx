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
} from "@/components/ui/sidebar";
import { BotDialog } from "@/features/home/_components/bot-dialog";

/**
 * @component AppSidebar
 * @description Application sidebar. The header has a plus menu (new bot / group chat); the footer shows the signed-in user via NavUser.
 */
export const AppSidebar = ({ children }: { children?: React.ReactNode }) => {
  // Dialog state lives here so it survives the dropdown closing and unmounting its items.
  const [botDialogOpen, setBotDialogOpen] = useState(false);

  return (
    <Sidebar>
      <SidebarHeader className="flex flex-row justify-end">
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
    </Sidebar>
  );
};
