"use client";

import type { MouseEventHandler, ReactNode } from "react";
import { Link, usePathname } from "@/i18n/navigation";
import type { NavHref } from "@/lib/nav-items";

type NavLinkProps = {
  href: NavHref;
  children: ReactNode;
  className?: string;
  onClick?: MouseEventHandler<HTMLAnchorElement>;
};

const BASE_CLASSES =
  "inline-flex min-h-11 items-center rounded px-2 text-ink underline-offset-8 transition-colors hover:text-brand aria-[current=page]:font-semibold aria-[current=page]:text-brand aria-[current=page]:underline";

export function NavLink({ href, children, className, onClick }: NavLinkProps) {
  const pathname = usePathname();
  const isActive =
    href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);

  return (
    <Link
      href={href}
      aria-current={isActive ? "page" : undefined}
      className={className ? `${BASE_CLASSES} ${className}` : BASE_CLASSES}
      onClick={onClick}
    >
      {children}
    </Link>
  );
}
