"use client";

import { useEffect, useState, type ReactNode } from "react";

type CooldownProps = {
  seconds: number;
  /** Rendered every second with the seconds left; 0 when the wait is over. */
  children: (remaining: number) => ReactNode;
};

/**
 * Counts down from `seconds` to 0 (contracts/ui-auth.md `resendTooSoon`). Give it a `key` that
 * changes with each server answer so a new wait restarts the count.
 */
export function Cooldown({ seconds, children }: CooldownProps) {
  const [remaining, setRemaining] = useState(Math.max(0, Math.ceil(seconds)));

  useEffect(() => {
    // Once at 0 the updater returns the same value, so React skips further renders.
    const timer = setInterval(() => {
      setRemaining((value) => Math.max(0, value - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  return <>{children(remaining)}</>;
}
