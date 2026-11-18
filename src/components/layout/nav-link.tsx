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
  "relative inline-flex min-h-11 items-center whitespace-nowrap rounded-sm px-3 text-foreground decoration-primary/50 decoration-1 underline-offset-[9px] transition-colors duration-150 hover:text-primary aria-[current=page]:text-primary aria-[current=page]:underline";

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
