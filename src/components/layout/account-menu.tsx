"use client";

import { useTranslations } from "next-intl";
import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { UserIcon } from "@/components/icons/user-icon";
import { usePathname } from "@/i18n/navigation";
import { useLogOut } from "./use-log-out";

type AccountMenuProps = {
  name: string;
  email: string;
};

/**
 * Desktop account menu (FR-020–FR-022, contracts/ui-auth.md "Account menu"). The button shows the
 * (truncated) name; the panel shows the full name, the email and "Log out". It opens with
 * Enter, Space or ArrowDown, and closes with Escape, Tab, an outside click or a route change.
 */
export function AccountMenu({ name, email }: AccountMenuProps) {
  const t = useTranslations("accountMenu");
  const tErrors = useTranslations("auth.errors");
  const menuId = useId();
  const buttonId = useId();
  const pathname = usePathname();
  const [isOpen, setIsOpen] = useState(false);
  const [lastPathname, setLastPathname] = useState(pathname);
  const containerRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const itemRef = useRef<HTMLButtonElement>(null);
  const { status, logOut } = useLogOut();

  // Close on route change (adjusting state during render, as the mobile menu does).
  if (pathname !== lastPathname) {
    setLastPathname(pathname);
    setIsOpen(false);
  }

  useEffect(() => {
    if (isOpen) itemRef.current?.focus();
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    function handlePointerDown(event: PointerEvent) {
      if (!containerRef.current?.contains(event.target as Node)) setIsOpen(false);
    }
    function handleKeyDown(event: globalThis.KeyboardEvent) {
      if (event.key === "Escape") {
        setIsOpen(false);
        buttonRef.current?.focus();
      }
    }
    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen]);

  function handleButtonKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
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
        className="inline-flex min-h-11 items-center gap-2 rounded px-2 text-ink transition-colors hover:text-brand"
      >
        <UserIcon className="size-5 shrink-0" />
        <span className="max-w-40 truncate">{name}</span>
      </button>

      <div
        id={menuId}
        role="menu"
        aria-labelledby={buttonId}
        hidden={!isOpen}
        className="absolute end-0 top-full z-50 mt-2 w-72 max-w-[calc(100vw-2rem)] rounded border border-line bg-surface p-2 shadow-xl"
      >
        <div role="none" className="flex flex-col gap-0.5 border-b border-line px-3 pt-2 pb-3">
          <span className="text-sm text-muted">{t("signedInAs")}</span>
          <span className="font-medium text-ink break-words">{name}</span>
          <span dir="ltr" className="text-start text-sm text-muted break-all">
            {email}
          </span>
        </div>
        <button
          ref={itemRef}
          type="button"
          role="menuitem"
          disabled={status === "pending"}
          aria-busy={status === "pending"}
          onClick={() => void logOut()}
          className="mt-1 flex min-h-11 w-full items-center rounded px-3 text-start font-medium text-ink hover:bg-brand-soft hover:text-brand disabled:opacity-60"
        >
          {status === "pending" ? t("loggingOut") : t("logOut")}
        </button>
        {status === "error" ? (
          <p role="alert" className="px-3 pt-2 text-sm font-medium text-red-700">
            {tErrors("unexpected")}
          </p>
        ) : null}
      </div>
    </div>
  );
}
