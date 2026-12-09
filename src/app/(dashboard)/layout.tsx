import type { Metadata } from "next";
import { cookies } from "next/headers";
import { Suspense } from "react";

import { AppSidebar } from "@/components/app-sidebar";
import { SidebarChatList } from "@/components/sidebar-chat-list";
import { SidebarChatSearch } from "@/components/sidebar-chat-search";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { getUserBots } from "@/queries/bots";

// Tab title for every dashboard page; the favicon comes from app/icon.svg.
export const metadata: Metadata = { title: "AI Teams" };

/**
 * @component DashboardShell
 * @description Reads the `sidebar_state` cookie (written by SidebarProvider) so the sidebar renders open/collapsed as the user left it. Reading cookies is dynamic, so this runs inside Suspense.
 */
const DashboardShell = async ({ children }: { children: React.ReactNode }) => {
  const cookieStore = await cookies();
  // No cookie yet (first visit) means open; the cookie stores "true" or "false".
  const defaultOpen = cookieStore.get("sidebar_state")?.value !== "false";

  // Bots for the group chat dialog; refreshed by the layout revalidation after bot changes.
  const bots = await getUserBots();

  return (
    <SidebarProvider defaultOpen={defaultOpen}>
      <AppSidebar
        bots={bots}
        search={
          <Suspense>
            <SidebarChatSearch />
          </Suspense>
        }
      >
        {/* requireAuth reads cookies, so the list must sit inside Suspense. */}
        <Suspense>
          <SidebarChatList />
        </Suspense>
      </AppSidebar>
      <SidebarInset>{children}</SidebarInset>
    </SidebarProvider>
  );
};

/**
 * @component DashboardLayout
 * @description Layout for the (dashboard) route group: wraps pages in the sidebar provider with the app sidebar, restoring its persisted state.
 */
const DashboardLayout = ({ children }: { children: React.ReactNode }) => {
  return (
    <Suspense>
      <DashboardShell>{children}</DashboardShell>
    </Suspense>
  );
};

export default DashboardLayout;
