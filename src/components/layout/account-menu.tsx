"use client";

import { useTranslations } from "next-intl";
import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { UserIcon } from "@/components/icons/user-icon";
import { Link, usePathname } from "@/i18n/navigation";
import { PendingLinkIndicator } from "./pending-link-indicator";
import { useLogOut } from "./use-log-out";

/** How long the menu takes to shrink away (globals.css, "Account menu and popovers"). */
const CLOSE_MS = 100;

type AccountMenuProps = {
  name: string;
  email: string;
  /** Shows the "Admin panel" item (specs/008-admin-panel FR-004); the server checks access. */
  isAdmin?: boolean;
};

/**
 * Desktop account menu (FR-020–FR-022, contracts/ui-auth.md "Account menu"). The button shows the
 * (truncated) name; the panel shows the full name, the email, "My account" (specs/009-user-profile
 * FR-001), "My orders" (specs/007-checkout FR-024a), "My wishlist" (specs/016-wishlist FR-010), "My reviews" (specs/017-product-reviews FR-025) and "Log out". It opens with Enter, Space or ArrowDown and focuses the first item; the
 * arrow keys, Home and End move between items. It closes with Escape, Tab, an outside click or a
 * route change. It grows from the button's corner and shrinks back; from the keyboard it opens
 * and closes at once (globals.css, "Account menu and popovers"; design-motion 2026-11-29). On
 * closing it stays shown (`data-state="closed"`) while it shrinks away, then becomes `hidden`, so
 * the way out plays in every browser.
 */
export function AccountMenu({ name, email, isAdmin = false }: AccountMenuProps) {
  const t = useTranslations("accountMenu");
  const tErrors = useTranslations("auth.errors");
  const menuId = useId();
  const buttonId = useId();
  const pathname = usePathname();
  const [isOpen, setIsOpen] = useState(false);
  // Shown while open and while shrinking away.
  const [isShown, setIsShown] = useState(false);
  const [lastPathname, setLastPathname] = useState(pathname);
  const containerRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const firstItemRef = useRef<HTMLAnchorElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const { status, logOut } = useLogOut();

  // Close on route change (adjusting state during render, as the mobile menu does).
  if (pathname !== lastPathname) {
    setLastPathname(pathname);
    setIsOpen(false);
  }
  if (isOpen && !isShown) setIsShown(true);

  // Hide the menu once it has shrunk away (at once when closed from the keyboard).
  useEffect(() => {
    if (isOpen || !isShown) return;
    const instant = buttonRef.current?.hasAttribute("data-instant") ?? false;
    const timer = window.setTimeout(() => setIsShown(false), instant ? 0 : CLOSE_MS);
    return () => window.clearTimeout(timer);
  }, [isOpen, isShown]);

  useEffect(() => {
    if (isOpen) firstItemRef.current?.focus({ preventScroll: true });
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    function handlePointerDown(event: PointerEvent) {
      if (!containerRef.current?.contains(event.target as Node)) setIsOpen(false);
    }
    function handleKeyDown(event: globalThis.KeyboardEvent) {
      if (event.key === "Escape") {
        buttonRef.current?.setAttribute("data-instant", "");
        setIsOpen(false);
        buttonRef.current?.focus({ preventScroll: true });
      }
    }
    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen]);

  function handleMenuKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const items = Array.from(menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? []);
    if (items.length === 0) return;
    const current = items.indexOf(document.activeElement as HTMLElement);
    const last = items.length - 1;
    const next = {
      ArrowDown: current >= last ? 0 : current + 1,
      ArrowUp: current <= 0 ? last : current - 1,
      Home: 0,
      End: last,
    }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    items[next].focus({ preventScroll: true });
  }

  function handleButtonKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (["Enter", " ", "ArrowDown"].includes(event.key)) event.currentTarget.setAttribute("data-instant", "");
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setIsOpen(true);
    }
  }

  return (
    <div
      ref={containerRef}
      className="relative"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setIsOpen(false);
      }}
    >
      <button
        ref={buttonRef}
        id={buttonId}
        type="button"
        aria-haspopup="menu"
        aria-expanded={isOpen}
        aria-controls={menuId}
        aria-label={t("label", { name })}
        onClick={() => setIsOpen((open) => !open)}
        onKeyDown={handleButtonKeyDown}
        onPointerDown={(event) => event.currentTarget.removeAttribute("data-instant")}
        data-slot="account-menu-button"
        className="inline-flex min-h-11 items-center gap-2 rounded-sm px-3 text-foreground transition-colors duration-150 hover:text-primary aria-expanded:text-primary"
      >
        <UserIcon className="size-6 shrink-0" />
        <span className="max-w-20 truncate xl:max-w-28">{name}</span>
      </button>

      <div
        ref={menuRef}
        id={menuId}
        role="menu"
        onKeyDown={handleMenuKeyDown}
        aria-labelledby={buttonId}
        hidden={!isShown}
        data-state={isOpen ? "open" : "closed"}
        // Closed but still shrinking away: out of reach for keyboard and screen readers.
        inert={!isOpen}
        data-slot="account-menu"
        className="absolute end-0 top-full z-50 mt-2 w-72 max-w-[calc(100vw-2rem)] rounded-lg border border-border bg-popover p-2 text-popover-foreground shadow-soft"
      >
        <div role="none" className="flex flex-col gap-0.5 border-b border-border px-3 pt-2 pb-3">
          <span className="text-sm text-muted-foreground">{t("signedInAs")}</span>
          <span className="font-medium text-foreground break-words">{name}</span>
          <span dir="ltr" className="text-start text-sm text-muted-foreground break-all">
            {email}
          </span>
        </div>
        <Link
          ref={firstItemRef}
          href="/account"
          role="menuitem"
          className="relative mt-1 flex min-h-11 w-full items-center rounded-sm px-3 text-start font-medium text-foreground transition-colors hover:bg-secondary hover:text-secondary-foreground"
        >
          {t("account")}
          <PendingLinkIndicator />
        </Link>
        <Link
          href="/orders"
          role="menuitem"
          className="relative flex min-h-11 w-full items-center rounded-sm px-3 text-start font-medium text-foreground transition-colors hover:bg-secondary hover:text-secondary-foreground"
        >
          {t("orders")}
          <PendingLinkIndicator />
        </Link>
        {/* specs/016-wishlist FR-010: the only way into the wishlist; no header icon. */}
        <Link
          href="/wishlist"
          role="menuitem"
          className="relative flex min-h-11 w-full items-center rounded-sm px-3 text-start font-medium text-foreground transition-colors hover:bg-secondary hover:text-secondary-foreground"
        >
          {t("wishlist")}
          <PendingLinkIndicator />
        </Link>
        {/* specs/017-product-reviews FR-025. */}
        <Link
          href="/reviews"
          role="menuitem"
          className="relative flex min-h-11 w-full items-center rounded-sm px-3 text-start font-medium text-foreground transition-colors hover:bg-secondary hover:text-secondary-foreground"
        >
          {t("reviews")}
          <PendingLinkIndicator />
        </Link>
        {isAdmin ? (
          <Link
            href="/admin"
            role="menuitem"
            className="relative flex min-h-11 w-full items-center rounded-sm px-3 text-start font-medium text-foreground transition-colors hover:bg-secondary hover:text-secondary-foreground"
          >
            {t("admin")}
            <PendingLinkIndicator />
          </Link>
        ) : null}
        <button
          type="button"
          role="menuitem"
          disabled={status === "pending"}
          aria-busy={status === "pending"}
          onClick={() => void logOut()}
          className="flex min-h-11 w-full items-center rounded-sm px-3 text-start font-medium text-foreground transition-colors hover:bg-secondary hover:text-secondary-foreground disabled:opacity-60"
        >
          {status === "pending" ? t("loggingOut") : t("logOut")}
        </button>
        {status === "error" ? (
          <p role="alert" className="px-3 pt-2 text-sm font-medium text-destructive">
            {tErrors("unexpected")}
          </p>
        ) : null}
      </div>
    </div>
  );
}
