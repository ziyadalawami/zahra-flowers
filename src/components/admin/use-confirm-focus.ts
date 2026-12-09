"use client";

import { useEffect, useRef } from "react";

/**
 * Focus for a two-step admin form (review, then confirm; cleanup 2026-12-09, from three copies):
 * when the action asks to confirm, the question's heading takes focus; after any other answer the
 * notice does, so a screen reader hears it (constitution III). Pass the action state; every new
 * answer is a new object, so the same answer twice still moves focus.
 */
export function useConfirmFocus(state: { status: string }) {
  const confirmHeadingRef = useRef<HTMLHeadingElement>(null);
  const noticeRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (state.status === "confirm") confirmHeadingRef.current?.focus();
    else if (state.status !== "idle") noticeRef.current?.focus();
  }, [state]);

  return { confirmHeadingRef, noticeRef };
}
