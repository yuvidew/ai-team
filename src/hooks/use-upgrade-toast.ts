"use client";

import { useRouter } from "next/navigation";
import { useCallback, useRef } from "react";

import { toast } from "@/components/ui/toast";

// Shows the "upgrade required" error toast with a button that opens the pricing page.
// Debounced because one blocked action can trigger several gated calls at once.
export const useUpgradeToast = () => {
  const router = useRouter();
  // Timestamp of the last toast, used to skip duplicates fired within a couple of seconds.
  const lastShownRef = useRef(0);

  return useCallback(() => {
    const now = Date.now();
    if (now - lastShownRef.current < 2000) return;
    lastShownRef.current = now;

    toast.add({
      title: "Upgrade required",
      description: "Bots and sandboxes are part of the Pro plan.",
      type: "error",
      actionProps: { children: "View plans", onClick: () => router.push("/pricing") },
    });
  }, [router]);
};
