"use client";

import type { MouseEventHandler, ReactNode } from "react";
import { Link, usePathname } from "@/i18n/navigation";
import { cn } from "@/lib/utils";
import { isNavItemActive, type NavHref } from "@/lib/nav-items";
import { useMenuPrefetch } from "./menu-prefetch";
import { PendingLinkIndicator } from "./pending-link-indicator";

type NavLinkProps = {
  href: NavHref;
  children: ReactNode;
  className?: string;
  onClick?: MouseEventHandler<HTMLAnchorElement>;
  /**
   * `caps`: the small label style. `display`: the header's and footer's links in the heading font,
   * like the shop's category line (brand round 2026-11-27; underlined like it since 2026-11-30).
   * `plain`: the caller sets the type.
   */
  tone?: "caps" | "display" | "plain";
};

const BASE_CLASSES =
  // The underline draws in from the reading start on hover and stays under the current page.
  "relative inline-flex min-h-11 items-center whitespace-nowrap rounded-sm px-3 text-foreground transition-colors duration-150 hover:text-primary aria-[current=page]:text-primary after:absolute after:inset-x-3 after:bottom-2 after:h-px after:origin-left after:scale-x-0 after:bg-primary/60 after:transition-transform after:duration-200 hover:after:scale-x-100 aria-[current=page]:after:scale-x-100 rtl:after:origin-right";

/**
 * The header's and footer's links: light heading type in the muted ink, the current page rose with
 * a fine rose line under it; hover draws a faint line in. Callers give `px-2`, which the line's
 * inset matches.
 */
const DISPLAY_CLASSES =
  "font-display text-base font-light text-muted-foreground xl:text-[1.05rem] hover:text-foreground aria-[current=page]:text-primary after:inset-x-2 after:absolute after:bottom-1.5 after:h-[1.5px] after:origin-left after:scale-x-0 after:rounded-full after:bg-primary after:transition-[scale,opacity] after:duration-200 after:ease-out hover:after:scale-x-100 hover:not-aria-[current=page]:after:opacity-35 aria-[current=page]:after:scale-x-100 rtl:after:origin-right";

export function NavLink({ href, children, className, onClick, tone = "caps" }: NavLinkProps) {
  const pathname = usePathname();
  const isActive = isNavItemActive(href, pathname);
  const prefetch = useMenuPrefetch();

  return (
    <Link
      href={href}
      prefetch={prefetch}
      aria-current={isActive ? "page" : undefined}
      className={cn(BASE_CLASSES, tone === "caps" && "label-text", tone === "display" && DISPLAY_CLASSES, className)}
      onClick={onClick}
    >
      {children}
      {/* Shows while a dynamic page such as the shop loads (005 research R18). */}
      <PendingLinkIndicator className="text-primary" />
    </Link>
  );
}
