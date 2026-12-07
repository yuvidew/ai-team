import { UserButton } from "@clerk/nextjs";

import { SidebarMenuButton } from "@/components/ui/sidebar";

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

/**
 * @component NavUser
 * @description Clerk's UserButton (name + avatar) rendered as a sidebar menu button, so it gets the same hover/active styling as other menu items.
 */
export const NavUser = () => {
  return (
    // The button shell supplies the hover/active styling; the UserButton trigger fills it.
    <SidebarMenuButton
      size="lg"
      className="p-0 group-data-[collapsible=icon]:[--nav-user-name-display:none] group-data-[collapsible=icon]:[--nav-user-padding:0.25rem]"
      render={<div />}
    >
      <UserButton showName appearance={userButtonAppearance} />
    </SidebarMenuButton>
  );
};
