"use client";

import { useLocale, useTranslations } from "next-intl";
import { useEffect } from "react";
import { UserIcon } from "@/components/icons/user-icon";
import { Link, usePathname } from "@/i18n/navigation";
import { useMenuPrefetch } from "./menu-prefetch";
import { PendingLinkIndicator } from "./pending-link-indicator";
import { useSession } from "@/lib/auth/auth-client";
import { isAdminUser } from "@/lib/auth/public-session";
import { isAuthPath } from "@/lib/auth/safe-return-path";
import { AccountMenu } from "./account-menu";
import { useLogOut } from "./use-log-out";

const CONTROL_CLASSES =
  "label-text inline-flex min-h-11 whitespace-nowrap items-center gap-2 rounded-sm px-3 text-foreground transition-colors duration-150 hover:text-primary";

type HeaderAccountProps = {
  /** `inline`: desktop header; `panel`: inside the mobile menu. */
  variant: "inline" | "panel";
};

/**
 * The header's account area (research R3, contracts/ui-auth.md header table). The session is
 * read in the browser so every page stays statically rendered. While it loads, an invisible
 * placeholder the size of the login link keeps the header from shifting.
 */
export function HeaderAccount({ variant }: HeaderAccountProps) {
  const t = useTranslations("nav");
  const prefetch = useMenuPrefetch();
  const locale = useLocale();
  const pathname = usePathname();
  const { data, isPending, refetch } = useSession();

  // Coming back through the back/forward cache must never show a stale logged-in header.
  useEffect(() => {
    function handlePageShow(event: PageTransitionEvent) {
      if (event.persisted) void refetch();
    }
    window.addEventListener("pageshow", handlePageShow);
    return () => window.removeEventListener("pageshow", handlePageShow);
  }, [refetch]);

  if (isPending) {
    return (
      <span aria-hidden="true" className={`${CONTROL_CLASSES} invisible`}>
        <UserIcon className="size-6 shrink-0" />
        <span>{t("login")}</span>
      </span>
    );
  }

  if (!data) {
    // Come back to this page after logging in, except from another auth page (FR-016).
    const href = isAuthPath(pathname)
      ? "/login"
      : { pathname: "/login", query: { next: `/${locale}${pathname === "/" ? "" : pathname}` } };
    return (
      <Link href={href} prefetch={prefetch} className={CONTROL_CLASSES}>
        <UserIcon className="size-6 shrink-0" />
        <span>{t("login")}</span>
      </Link>
    );
  }

  const isAdmin = isAdminUser(data.user);
  if (variant === "inline") {
    return <AccountMenu name={data.user.name} email={data.user.email} isAdmin={isAdmin} />;
  }
  return <AccountPanel name={data.user.name} email={data.user.email} isAdmin={isAdmin} />;
}

/**
 * Mobile menu version: plain text, "My account" (specs/009-user-profile FR-001), "My orders" and "My wishlist" (specs/016-wishlist FR-010) and "My reviews" (specs/017-product-reviews) links, an "Admin panel" link for admins
 * (specs/008-admin-panel FR-004) and a "Log out" button, not a nested menu.
 */
function AccountPanel({ name, email, isAdmin }: { name: string; email: string; isAdmin: boolean }) {
  const t = useTranslations("accountMenu");
  const prefetch = useMenuPrefetch();
  const tErrors = useTranslations("auth.errors");
  const { status, logOut } = useLogOut();

  return (
    <section className="flex flex-col gap-1 rounded-lg bg-secondary/60 p-4">
      <span className="text-sm text-muted-foreground">{t("signedInAs")}</span>
      <span className="font-medium text-foreground break-words">{name}</span>
      <span dir="ltr" className="text-start text-sm text-muted-foreground break-all">
        {email}
      </span>
      <Link
        prefetch={prefetch}
        href="/account"
        className="relative mt-2 inline-flex min-h-11 items-center font-medium text-primary underline-offset-4 hover:underline"
      >
        {t("account")}
        <PendingLinkIndicator />
      </Link>
      <Link
        prefetch={prefetch}
        href="/orders"
        className="relative inline-flex min-h-11 items-center font-medium text-primary underline-offset-4 hover:underline"
      >
        {t("orders")}
        <PendingLinkIndicator />
      </Link>
      <Link
        prefetch={prefetch}
        href="/wishlist"
        className="relative inline-flex min-h-11 items-center font-medium text-primary underline-offset-4 hover:underline"
      >
        {t("wishlist")}
        <PendingLinkIndicator />
      </Link>
      <Link
        prefetch={prefetch}
        href="/reviews"
        className="relative inline-flex min-h-11 items-center font-medium text-primary underline-offset-4 hover:underline"
      >
        {t("reviews")}
        <PendingLinkIndicator />
      </Link>
      {isAdmin ? (
        <Link
          prefetch={prefetch}
          href="/admin"
          className="relative inline-flex min-h-11 items-center font-medium text-primary underline-offset-4 hover:underline"
        >
          {t("admin")}
          <PendingLinkIndicator />
        </Link>
      ) : null}
      <button
        type="button"
        disabled={status === "pending"}
        aria-busy={status === "pending"}
        onClick={() => void logOut()}
        className="mt-2 inline-flex min-h-11 items-center justify-center rounded-sm border border-primary/40 px-5 font-medium text-primary transition-colors hover:border-primary hover:bg-secondary disabled:opacity-60"
      >
        {status === "pending" ? t("loggingOut") : t("logOut")}
      </button>
      {status === "error" ? (
        <p role="alert" className="text-sm font-medium text-destructive">
          {tErrors("unexpected")}
        </p>
      ) : null}
    </section>
  );
}
