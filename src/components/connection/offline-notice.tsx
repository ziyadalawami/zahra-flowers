"use client";

import { WifiOffIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useRef } from "react";
import { useOnline } from "./use-online";

/** The notice's height while open, `0px` otherwise; things placed under the header add it. */
export const OFFLINE_NOTICE_HEIGHT_VAR = "--offline-notice-height";

/**
 * A slim notice at the top of the sticky header while the device is offline
 * (specs/023-offline-forms US3, FR-009, contracts/ui.md §4), so it stays in view wherever the
 * shopper has scrolled. It is part of the header, so it hides nothing the header doesn't; while
 * open it writes its height to `--offline-notice-height` on <html>, and the places that sit under
 * the header (mobile menu, sticky summaries, scroll margins) add it.
 *
 * It stays mounted so it can open and close smoothly: closed is a zero-height row
 * (globals.css `.offline-notice`). The server and no-JS render count as online, so they show
 * nothing. A visually hidden live region, always mounted, reads it out; the bar itself is hidden
 * from screen readers. `preview` shows it open on the style guide, without touching the page.
 */
export function OfflineNotice({ preview = false }: { preview?: boolean }) {
  const t = useTranslations("connection");
  const online = useOnline();
  const open = preview || !online;
  const barRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const bar = barRef.current;
    if (preview || !open || !bar) return;
    const root = document.documentElement;
    const write = () => root.style.setProperty(OFFLINE_NOTICE_HEIGHT_VAR, `${bar.offsetHeight}px`);
    write();
    const observer = new ResizeObserver(write);
    observer.observe(bar);
    return () => {
      observer.disconnect();
      root.style.removeProperty(OFFLINE_NOTICE_HEIGHT_VAR);
    };
  }, [open, preview]);

  return (
    <>
      <span aria-live="polite" data-slot="offline-notice-live" className="sr-only">
        {open && !preview ? t("notice") : null}
      </span>
      <div data-slot={preview ? "offline-notice-preview" : "offline-notice"} data-state={open ? "open" : "closed"} aria-hidden="true" className="offline-notice">
        <div className="offline-notice-clip">
          <div ref={barRef} className="offline-notice-bar border-b border-[color-mix(in_srgb,var(--warning)_32%,transparent)] bg-[color-mix(in_srgb,var(--warning)_10%,var(--card))] text-foreground">
            <p className="mx-auto flex max-w-7xl items-center justify-center gap-2 px-4 py-2 text-center text-sm">
              <WifiOffIcon aria-hidden="true" strokeWidth={1.25} className="size-4 shrink-0 text-warning" />
              <span className="label-text">{t("notice")}</span>
            </p>
          </div>
        </div>
      </div>
    </>
  );
}
