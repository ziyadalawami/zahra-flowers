import { getTranslations } from "next-intl/server";
import { CartIcon } from "@/components/icons/cart-icon";
import { Link } from "@/i18n/navigation";
import { HeaderAccount } from "./header-account";
import { LanguageSwitch } from "./language-switch";
import { MainNav } from "./main-nav";
import { MobileMenu } from "./mobile-menu";

/**
 * Shared header (FR-002). Order in LTR: logo, nav, language switch, account (login link or
 * account menu), cart, menu button. The whole row mirrors in RTL through logical utilities.
 */
export async function SiteHeader() {
  const t = await getTranslations();

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-surface">
      <div className="mx-auto flex h-16 w-full max-w-6xl items-center gap-2 px-4 lg:gap-6">
        <Link
          href="/"
          className="me-auto inline-flex min-h-11 min-w-0 items-center truncate rounded text-lg font-semibold text-brand lg:me-0"
        >
          {t("common.storeName")}
        </Link>

        <MainNav className="hidden flex-1 justify-center lg:flex" />

        <div className="hidden items-center gap-2 lg:flex">
          <LanguageSwitch />
          <HeaderAccount variant="inline" />
        </div>

        <Link
          href="/cart"
          aria-label={t("nav.cart")}
          className="inline-flex size-11 shrink-0 items-center justify-center rounded text-ink transition-colors hover:text-brand"
        >
          <CartIcon className="size-6" />
        </Link>

        <MobileMenu className="lg:hidden">
          <LanguageSwitch />
          <HeaderAccount variant="panel" />
        </MobileMenu>
      </div>
    </header>
  );
}
