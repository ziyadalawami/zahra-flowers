"use client";

import { useEffect } from "react";
import { shouldHoldSubmit } from "@/lib/connection/connection-rules";

/** Dispatched (bubbling) on a form whose submit was held while offline; `OfflineSubmitToast` listens for it. */
export const OFFLINE_SUBMIT_EVENT = "zahra:offline-submit";

/**
 * Holds every form submit while the device reports it is offline (specs/023-offline-forms FR-001,
 * FR-002, research R2, contracts/ui.md §1). One capture listener on `window` runs before React's
 * own listeners: `preventDefault()` stops React from starting the form's action, and
 * `stopPropagation()` keeps `onSubmit` handlers (search) from running. Nothing is sent, so the page,
 * the typed values and the chosen files stay. Without JavaScript this never runs and the browser
 * handles the post itself. Renders nothing.
 */
export function OfflineSubmitGuard() {
  useEffect(() => {
    function holdWhileOffline(event: SubmitEvent) {
      if (!shouldHoldSubmit(navigator.onLine)) return;
      event.preventDefault();
      event.stopPropagation();
      event.target?.dispatchEvent(new CustomEvent(OFFLINE_SUBMIT_EVENT, { bubbles: true }));
    }
    window.addEventListener("submit", holdWhileOffline, { capture: true });
    return () => window.removeEventListener("submit", holdWhileOffline, { capture: true });
  }, []);
  return null;
}
