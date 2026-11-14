"use client";

import { useLocale, useTranslations } from "next-intl";
import { useEffect } from "react";
import { UserIcon } from "@/components/icons/user-icon";
import { Link, usePathname } from "@/i18n/navigation";
import { useSession } from "@/lib/auth/auth-client";
import { isAuthPath } from "@/lib/auth/safe-return-path";
import { AccountMenu } from "./account-menu";
import { useLogOut } from "./use-log-out";

const CONTROL_CLASSES =
  "inline-flex min-h-11 items-center gap-2 rounded px-2 text-ink transition-colors hover:text-brand";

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
        <UserIcon className="size-5 shrink-0" />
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
      <Link href={href} className={CONTROL_CLASSES}>
        <UserIcon className="size-5 shrink-0" />
        <span>{t("login")}</span>
      </Link>
    );
  }

  if (variant === "inline") {
    return <AccountMenu name={data.user.name} email={data.user.email} />;
  }
  return <AccountPanel name={data.user.name} email={data.user.email} />;
}

/** Mobile menu version: plain text and a "Log out" button, not a nested menu. */
function AccountPanel({ name, email }: { name: string; email: string }) {
  const t = useTranslations("accountMenu");
  const tErrors = useTranslations("auth.errors");
  const { status, logOut } = useLogOut();

  return (
    <section className="flex flex-col gap-1 px-2">
      <span className="text-sm text-muted">{t("signedInAs")}</span>
      <span className="font-medium text-ink break-words">{name}</span>
      <span dir="ltr" className="text-start text-sm text-muted break-all">
        {email}
      </span>
      <button
        type="button"
        disabled={status === "pending"}
        aria-busy={status === "pending"}
        onClick={() => void logOut()}
        className="mt-1 inline-flex min-h-11 items-center rounded px-2 -mx-2 text-start font-medium text-ink hover:text-brand disabled:opacity-60"
      >
        {status === "pending" ? t("loggingOut") : t("logOut")}
      </button>
      {status === "error" ? (
        <p role="alert" className="text-sm font-medium text-red-700">
          {tErrors("unexpected")}
        </p>
      ) : null}
    </section>
  );
}
