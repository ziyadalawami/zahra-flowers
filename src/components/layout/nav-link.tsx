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
   * `caps`: the small label style (footer). `display`: the header's links in the heading font,
   * like the shop's category line (brand round 2026-11-27), with no underline. `plain`: the caller
   * sets the type.
   */
  tone?: "caps" | "display" | "plain";
};

const BASE_CLASSES =
  // The underline draws in from the reading start on hover and stays under the current page.
  "relative inline-flex min-h-11 items-center whitespace-nowrap rounded-sm px-3 text-foreground transition-colors duration-150 hover:text-primary aria-[current=page]:text-primary after:absolute after:inset-x-3 after:bottom-2 after:h-px after:origin-left after:scale-x-0 after:bg-primary/60 after:transition-transform after:duration-200 hover:after:scale-x-100 aria-[current=page]:after:scale-x-100 rtl:after:origin-right";

/** The header's links: light heading type in the muted ink, the current page rose and heavier. */
const DISPLAY_CLASSES =
  "font-display text-base font-light text-muted-foreground xl:text-[1.05rem] hover:text-foreground after:hidden aria-[current=page]:font-medium aria-[current=page]:text-primary";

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
