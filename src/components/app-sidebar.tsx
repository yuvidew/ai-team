import { NavUser } from "@/components/nav-user";
import {
  Sidebar,
  SidebarFooter,
  SidebarMenu,
  SidebarMenuItem,
} from "@/components/ui/sidebar";

/**
 * @component AppSidebar
 * @description Application sidebar. The footer shows the signed-in user via NavUser.
 */
export const AppSidebar = () => {
  return (
    <Sidebar>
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
