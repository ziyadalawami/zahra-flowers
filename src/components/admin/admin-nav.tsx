"use client";

import { useTranslations } from "next-intl";
import { useEffect, useRef } from "react";
import { PendingLinkIndicator } from "@/components/layout/pending-link-indicator";
import { Link, usePathname } from "@/i18n/navigation";
import { cn } from "@/lib/utils";

const ITEMS = [
  { href: "/admin/orders", key: "orders" },
  { href: "/admin/customers", key: "customers" },
  { href: "/admin/delivery", key: "delivery" },
  { href: "/admin/coupons", key: "coupons" },
  { href: "/admin/products", key: "products" },
  { href: "/admin/reviews", key: "reviews" },
  { href: "/admin/categories", key: "categories" },
  { href: "/admin/occasions", key: "occasions" },
] as const;

/**
 * The panel's sections (specs/008-admin-panel contracts/ui-admin.md). A client component only to
 * read the path for `aria-current`. On phones the row scrolls sideways inside itself, so the page
 * never scrolls horizontally (FR-026); the current section is scrolled into view in that row.
 */
export function AdminNav() {
  const t = useTranslations("admin.nav");
  const pathname = usePathname();
  const listRef = useRef<HTMLUListElement>(null);

  useEffect(() => {
    // Only the row scrolls (block "nearest" leaves the page where it is).
    listRef.current?.querySelector('[aria-current="page"]')?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [pathname]);

  return (
    <nav aria-label={t("label")} className="-mx-4 sm:mx-0">
      <ul ref={listRef} className="flex gap-1 overflow-x-auto px-4 pb-1 sm:flex-wrap sm:px-0">
        {ITEMS.map((item) => {
          const current = pathname === item.href || pathname.startsWith(`${item.href}/`);
          return (
            <li key={item.href} className="shrink-0">
              <Link
                href={item.href}
                aria-current={current ? "page" : undefined}
                className={cn(
                  "label-caps relative inline-flex min-h-11 items-center rounded-sm border px-4 transition-colors duration-150",
                  current
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-card text-foreground hover:border-primary hover:text-primary",
                )}
              >
                {t(item.key)}
                <PendingLinkIndicator />
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
