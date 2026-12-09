"use client";

import { GaugeIcon } from "lucide-react";
import { useSyncExternalStore } from "react";

import { UserButton } from "@clerk/nextjs";

import { SidebarMenuButton } from "@/components/ui/sidebar";
import { Skeleton } from "@/components/ui/skeleton";

// Makes Clerk's UserButton fill a sidebar menu row: name first, avatar at the end.
// Inline style objects are used so they win over Clerk's own styles regardless of CSS order.
const userButtonAppearance = {
  elements: {
    // Every wrapper stretches to the full menu row so the whole row is the click target.
    rootBox: {
      width: "100%",
      height: "100%",
    },
    userButtonBox: {
      // Reversed so the avatar sits at the end and the name comes first.
      flexDirection: "row-reverse",
      width: "100%",
      height: "100%",
    },
    userButtonTrigger: {
      width: "100%",
      height: "100%",
      // Padding/name visibility come from CSS vars so the collapsed sidebar can shrink this to a 32px avatar-only button.
      padding: "var(--nav-user-padding, 0.5rem)",
      borderRadius: "calc(var(--radius) - 2px)",
      boxShadow: "none",
      justifyContent: "space-between",
      // Transparent in every state so the menu button's own hover/active background shows through.
      backgroundColor: "transparent",
      "&:hover": { backgroundColor: "transparent" },
      "&:focus": { backgroundColor: "transparent", boxShadow: "none" },
      "&:active": { backgroundColor: "transparent" },
    },
    userButtonAvatarBox: {
      width: "1.5rem",
      height: "1.5rem",
    },
    userButtonOuterIdentifier: {
      order: -1,
      flex: 1,
      textAlign: "left",
      color: "inherit",
      fontSize: "0.875rem",
      fontWeight: "inherit",
      display: "var(--nav-user-name-display, block)",
      overflow: "hidden",
      textOverflow: "ellipsis",
      whiteSpace: "nowrap",
    },
  },
} as const;

// False while rendering on the server and during hydration, true afterwards (no effect/state needed).
const useIsClient = () =>
  useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );

/**
 * @component NavUser
 * @description Clerk's UserButton (name + avatar) rendered as a sidebar menu button, so it gets the same hover/active styling as other menu items.
 */
export const NavUser = () => {
  // Clerk mounts the UserButton in the browser only, so the server HTML has no node for it and hydration
  // would mismatch. Until the client takes over, a same-size skeleton holds the spot.
  const isClient = useIsClient();

  return (
    // The button shell supplies the hover/active styling; the UserButton trigger fills it.
    <SidebarMenuButton
      size="lg"
      className="p-0 group-data-[collapsible=icon]:[--nav-user-name-display:none] group-data-[collapsible=icon]:[--nav-user-padding:0.25rem]"
      render={<div />}
    >
      {isClient ? (
        <UserButton showName appearance={userButtonAppearance}>
          {/* Extra menu entry that opens the usage page; Manage account and Sign out stay in place. */}
          <UserButton.MenuItems>
            <UserButton.Link label="Usage" labelIcon={<GaugeIcon className="size-4" />} href="/usage" />
            <UserButton.Action label="manageAccount" />
            <UserButton.Action label="signOut" />
          </UserButton.MenuItems>
        </UserButton>
      ) : (
        <div className="flex size-full items-center justify-between gap-2 p-2 group-data-[collapsible=icon]:p-1">
          <Skeleton className="h-4 flex-1 group-data-[collapsible=icon]:hidden" />
          <Skeleton className="size-6 shrink-0 rounded-full" />
        </div>
      )}
    </SidebarMenuButton>
  );
};
