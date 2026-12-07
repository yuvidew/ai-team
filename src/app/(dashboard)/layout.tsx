import { Suspense } from "react";

import { AppSidebar } from "@/components/app-sidebar";
import { SidebarChatSearch } from "@/components/sidebar-chat-search";
import { SidebarChatList } from "@/components/sidebar-chat-list";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";

/**
 * @component DashboardLayout
 * @description Layout for the (dashboard) route group: wraps pages in the sidebar provider with the app sidebar.
 */
const DashboardLayout = ({ children }: { children: React.ReactNode }) => {
  return (
    <SidebarProvider>
      <AppSidebar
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

export default DashboardLayout;
