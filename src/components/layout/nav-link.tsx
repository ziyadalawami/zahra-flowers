"use client";

import type { MouseEventHandler, ReactNode } from "react";
import { Link, usePathname } from "@/i18n/navigation";
import { cn } from "@/lib/utils";
import { isNavItemActive, type NavHref } from "@/lib/nav-items";
import { PendingLinkIndicator } from "./pending-link-indicator";

type NavLinkProps = {
  href: NavHref;
  children: ReactNode;
  className?: string;
  onClick?: MouseEventHandler<HTMLAnchorElement>;
  /** `caps`: small tracked capitals (header, footer). `plain`: the caller sets the type. */
  tone?: "caps" | "plain";
};

const BASE_CLASSES =
  // The underline draws in from the reading start on hover and stays under the current page.
  "relative inline-flex min-h-11 items-center whitespace-nowrap rounded-sm px-3 text-foreground transition-colors duration-150 hover:text-primary aria-[current=page]:text-primary after:absolute after:inset-x-3 after:bottom-2 after:h-px after:origin-left after:scale-x-0 after:bg-primary/60 after:transition-transform after:duration-200 hover:after:scale-x-100 aria-[current=page]:after:scale-x-100 rtl:after:origin-right";

export function NavLink({ href, children, className, onClick, tone = "caps" }: NavLinkProps) {
  const pathname = usePathname();
  const isActive = isNavItemActive(href, pathname);

  return (
    <Link
      href={href}
      aria-current={isActive ? "page" : undefined}
      className={cn(BASE_CLASSES, tone === "caps" && "label-caps", className)}
      onClick={onClick}
    >
      {children}
      {/* Shows while a dynamic page such as the shop loads (005 research R18). */}
      <PendingLinkIndicator className="text-primary" />
    </Link>
  );
}
