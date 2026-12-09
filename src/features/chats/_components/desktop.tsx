"use client";

import { RefreshCwIcon } from "lucide-react";
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { createPortal } from "react-dom";
import { cn } from "cn";

import { getChatDesktopUrl } from "@/actions/sandbox";
import { useLimitToast, useUpgradeToast } from "@/hooks/use-upgrade-toast";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Spinner } from "@/components/ui/spinner";

type DesktopContextValue = {
  // Starts loading the desktop the first time it is needed; later calls are no-ops.
  activate: () => void;
  refresh: () => void;
  openFullscreen: () => void;
  setPanelSlot: (el: HTMLElement | null) => void;
  status: "idle" | "loading" | "ready" | "error";
  name: string;
};

const DesktopContext = createContext<DesktopContextValue | null>(null);

// Reads the shared desktop session; must be used inside DesktopProvider.
const useDesktop = () => {
  const ctx = useContext(DesktopContext);
  if (!ctx) throw new Error("useDesktop must be used within DesktopProvider");
  return ctx;
};

type Rect = { left: number; top: number; width: number; height: number };

/**
 * @component DesktopProvider
 * @description Owns the single noVNC iframe of a chat. The iframe is rendered once in a fixed layer and
 * laid over whichever slot is active (the panel preview, or the fullscreen dialog), so it never reloads
 * when switching between them. The dialog only closes via its close button.
 * @param chatId Chat whose bot's sandbox desktop is shown.
 * @param name Display name used in labels ("<name>'s screen").
 */
export const DesktopProvider = ({ chatId, name, children }: { chatId: string; name: string; children: ReactNode }) => {
  // Guards the one-time first load.
  const activatedRef = useRef(false);
  const [url, setUrl] = useState<string | null>(null);
  const [status, setStatus] = useState<DesktopContextValue["status"]>("idle");
  // Bumped to remount the iframe on refresh.
  const [nonce, setNonce] = useState(0);
  const [open, setOpen] = useState(false);
  // Slot elements the iframe is aligned to (state so a change re-runs the tracking effect).
  const [panelSlot, setPanelSlot] = useState<HTMLElement | null>(null);
  const [dialogSlot, setDialogSlot] = useState<HTMLElement | null>(null);
  const [rect, setRect] = useState<Rect | null>(null);
  const iframeRef = useRef<HTMLIFrameElement>(null);
  // Error toast with a link to the pricing page, shown when the free plan blocks the desktop.
  const showUpgradeToast = useUpgradeToast();
  // Error toast with a link to the usage page, shown when the period allowance is spent.
  const showLimitToast = useLimitToast();

  // Fetches a fresh signed URL (starting the sandbox desktop if needed).
  const load = useCallback(async () => {
    setStatus("loading");
    const result = await getChatDesktopUrl(chatId);
    if (result.ok) {
      setUrl(result.url);
      setNonce((n) => n + 1);
      setStatus("ready");
    } else {
      setStatus("error");
      if (result.upgradeRequired) showUpgradeToast();
      else if (result.limitReached) showLimitToast(result.error);
    }
  }, [chatId, showUpgradeToast, showLimitToast]);

  // Loads once, the first time the panel is shown.
  const activate = useCallback(() => {
    if (activatedRef.current) return;
    activatedRef.current = true;
    void load();
  }, [load]);

  const target = open ? dialogSlot : panelSlot;

  // Keeps the fixed iframe layer glued to the active slot, including during dialog animations and panel drags.
  useEffect(() => {
    if (!target) return;
    let frame = 0;
    let last = "";
    const tick = () => {
      const r = target.getBoundingClientRect();
      const key = `${r.left}|${r.top}|${r.width}|${r.height}`;
      if (key !== last) {
        last = key;
        setRect({ left: r.left, top: r.top, width: r.width, height: r.height });
      }
      frame = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(frame);
  }, [target]);

  // Gives the remote desktop keyboard focus when the fullscreen dialog opens.
  useEffect(() => {
    if (!open) return;
    const timer = setTimeout(() => iframeRef.current?.focus(), 250);
    return () => clearTimeout(timer);
  }, [open]);

  const visible = !!target && !!rect && rect.width > 1 && rect.height > 1;

  return (
    <DesktopContext
      value={{
        activate,
        refresh: () => void load(),
        openFullscreen: () => setOpen(true),
        setPanelSlot,
        status,
        name,
      }}
    >
      {children}
      {url &&
        createPortal(
          <div
            role={open ? undefined : "button"}
            tabIndex={open ? undefined : 0}
            aria-label={open ? undefined : "Open desktop in fullscreen"}
            onClick={open ? undefined : () => setOpen(true)}
            onKeyDown={open ? undefined : (e) => e.key === "Enter" && setOpen(true)}
            className={cn("fixed overflow-hidden rounded-sm bg-muted", !open && "cursor-pointer", !visible && "invisible")}
            // Geometry and stacking are inline: they follow the active slot, and fullscreen must sit above the dialog (z-50).
            style={{
              zIndex: open ? 60 : 10,
              ...(rect && { left: rect.left, top: rect.top, width: rect.width, height: rect.height }),
            }}
          >
            <iframe
              key={nonce}
              ref={iframeRef}
              src={url}
              title={`${name}'s screen`}
              allow="clipboard-read; clipboard-write"
              tabIndex={open ? 0 : -1}
              // In the panel the preview is click-only; input is accepted once fullscreen.
              className={cn("size-full border-0", !open && "pointer-events-none")}
            />
          </div>,
          document.body,
        )}
      {/* Non-modal so the iframe layer above it stays interactive; every close path except the X is cancelled. */}
      <Dialog
        open={open}
        modal={false}
        disablePointerDismissal
        onOpenChange={(next, details) => {
          if (!next && details.reason !== "close-press") {
            details.cancel();
            return;
          }
          setOpen(next);
        }}
      >
        <DialogContent
          // Inline sizes so the dialog (and the slot inside it) always has a real height and width.
          style={{ height: "90svh", gridTemplateRows: "auto minmax(0, 1fr)", maxWidth: "min(90vw, 1400px)" }}
        >
          <DialogHeader>
            <DialogTitle>{name}&apos;s screen</DialogTitle>
          </DialogHeader>
          {/* Fills the dialog's second grid row; the shared VNC layer is laid over it. */}
          <div ref={setDialogSlot} className="flex min-h-0 items-center justify-center rounded-sm bg-muted">
            {status === "loading" && <Spinner />}
          </div>
        </DialogContent>
      </Dialog>
    </DesktopContext>
  );
};

/**
 * @component DesktopPreview
 * @description Preview shown in the right panel: a framed slot the shared VNC iframe is laid over, a refresh button and the caption.
 */
export const DesktopPreview = () => {
  const { setPanelSlot, refresh, status, name } = useDesktop();

  return (
    <div className="flex h-full flex-col items-center gap-4 overflow-auto p-6">
      <div className="flex w-full justify-end">
        <Button variant="ghost" size="icon" aria-label="Reload desktop" onClick={refresh} disabled={status === "loading"}>
          {status === "loading" ? <Spinner /> : <RefreshCwIcon />}
        </Button>
      </div>
      <div className="w-full  overflow-hidden rounded-md border bg-muted p-1.5">
        <div ref={setPanelSlot} className="relative aspect-video w-full overflow-hidden rounded-sm bg-muted">
          {status === "error" && (
            <p className="absolute inset-0 flex items-center justify-center p-4 text-center text-sm text-muted-foreground">
              Couldn&apos;t load the desktop. Try reloading.
            </p>
          )}
        </div>
      </div>
      <p className="text-sm text-muted-foreground">{name}&apos;s screen</p>
    </div>
  );
};

// Lets the side panel trigger the lazy first load when it becomes visible.
export const useActivateDesktop = () => useDesktop().activate;
