"use client";

import { createContext, useCallback, useContext, useRef } from "react";
import type { ReactNode, RefObject } from "react";
import type { PanelImperativeHandle } from "react-resizable-panels";

import { ResizablePanel } from "@/components/ui/resizable";
import { DesktopPreview, useActivateDesktop } from "@/features/chats/_components/desktop";

type ChatPanelContextValue = {
  panelRef: RefObject<PanelImperativeHandle | null>;
  toggle: () => void;
};

const ChatPanelContext = createContext<ChatPanelContextValue | null>(null);

/**
 * @component ChatPanelProvider
 * @description Holds the imperative handle of the right-hand panel so the header button can toggle it from outside the panel group.
 */
export const ChatPanelProvider = ({ children }: { children: ReactNode }) => {
  // Imperative handle of the right panel; attached by ChatSidePanel.
  const panelRef = useRef<PanelImperativeHandle | null>(null);

  // Expands the panel when collapsed, collapses it otherwise.
  const toggle = useCallback(() => {
    const panel = panelRef.current;
    if (!panel) return;
    if (panel.isCollapsed()) panel.expand();
    else panel.collapse();
  }, []);

  return <ChatPanelContext value={{ panelRef, toggle }}>{children}</ChatPanelContext>;
};

// Reads the panel toggle; must be used inside ChatPanelProvider.
export const useChatPanel = () => {
  const ctx = useContext(ChatPanelContext);
  if (!ctx) throw new Error("useChatPanel must be used within ChatPanelProvider");
  return ctx;
};

/**
 * @component ChatSidePanel
 * @description Collapsible, initially hidden right-hand resizable panel showing the bot's desktop preview; loads the desktop the first time it opens.
 */
export const ChatSidePanel = () => {
  const { panelRef } = useChatPanel();
  const activate = useActivateDesktop();
  return (
    <ResizablePanel
      panelRef={panelRef}
      collapsible
      defaultSize="0%"
      collapsedSize="0%"
      minSize="20%"
      maxSize="50%"
      onResize={(size) => size.inPixels > 0 && activate()}
    >
      <DesktopPreview />
    </ResizablePanel>
  );
};
