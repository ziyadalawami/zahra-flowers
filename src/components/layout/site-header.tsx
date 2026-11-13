import { getTranslations } from "next-intl/server";
import { CartIcon } from "@/components/icons/cart-icon";
import { UserIcon } from "@/components/icons/user-icon";
import { Link } from "@/i18n/navigation";
import { LanguageSwitch } from "./language-switch";
import { MainNav } from "./main-nav";
import { MobileMenu } from "./mobile-menu";

const CONTROL_CLASSES =
  "inline-flex min-h-11 items-center gap-2 rounded px-2 text-ink transition-colors hover:text-brand";

/**
 * Shared header (FR-002). Order in LTR: logo, nav, language switch, login, cart,
 * menu button. The whole row mirrors in RTL through logical utilities.
 */
export async function SiteHeader() {
  const t = await getTranslations();

  const loginLink = (
    <Link href="/login" className={CONTROL_CLASSES}>
      <UserIcon className="size-5 shrink-0" />
      <span>{t("nav.login")}</span>
    </Link>
  );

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
          {loginLink}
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
          {loginLink}
        </MobileMenu>
      </div>
    </header>
  );
}
