"use client";

import { useSyncExternalStore } from "react";

// Subscribes to a once-a-minute tick; the snapshot is the current minute, so React re-renders each minute.
const subscribe = (onChange: () => void) => {
  const id = setInterval(onChange, 30_000);
  return () => clearInterval(id);
};
const getSnapshot = () => Math.floor(Date.now() / 60_000);

// Formats a millisecond span as "3d 4h 12m" (days shown only when non-zero).
const formatRemaining = (ms: number) => {
  const totalMinutes = Math.max(0, Math.floor(ms / 60_000));
  const d = Math.floor(totalMinutes / 1440);
  const h = Math.floor((totalMinutes % 1440) / 60);
  const m = totalMinutes % 60;
  return [d > 0 ? `${d}d` : null, `${h}h`, `${m}m`].filter(Boolean).join(" ");
};

/**
 * @component ResetCountdown
 * @description Live "time until the allowance resets" text that counts down to the end of the current usage window.
 * @param resetAt ISO timestamp of the reset.
 * @param serverNow Server time (ms), used for the first render so server and client HTML match.
 */
export const ResetCountdown = ({ resetAt, serverNow }: { resetAt: string; serverNow: number }) => {
  // Server render and hydration use the server clock; afterwards the browser clock takes over.
  const nowMinute = useSyncExternalStore(subscribe, getSnapshot, () => Math.floor(serverNow / 60_000));
  const remaining = new Date(resetAt).getTime() - nowMinute * 60_000;

  return <span suppressHydrationWarning>{formatRemaining(remaining)}</span>;
};
