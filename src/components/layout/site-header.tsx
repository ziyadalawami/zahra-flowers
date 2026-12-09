import { OfflineNotice } from "@/components/connection/offline-notice";
import { SiteLogo } from "@/components/brand/site-logo";
import { HeaderCartLink } from "@/components/cart/header-cart-link";
import { Link } from "@/i18n/navigation";
import { HeaderAccount } from "./header-account";
import { HeaderSearchToggle } from "./header-search-toggle";
import { LanguageSwitch } from "./language-switch";
import { MainNav } from "./main-nav";
import { MobileMenu } from "./mobile-menu";
import { SearchBox } from "./search-box";

/**
 * Shared header (FR-002). Order in LTR: logo, nav, search, language switch, account (login link
 * or account menu), cart (with its item count, specs/006-shopping-cart US3), menu button. Below `xl` the search is an icon that opens a search row
 * under the header (specs/005-shop-discovery FR-010). The whole row mirrors in RTL through logical utilities.
 */
export async function SiteHeader() {
  return (
    // The frosted background lives on a pseudo-element: a backdrop-filter on the header itself
    // would become the containing block of the mobile menu's fixed panel and squash it.
    <header className="sticky top-0 z-40 border-b border-border/70 before:absolute before:inset-0 before:-z-10 before:bg-background/90 before:backdrop-blur-md">
      {/* At the top of the sticky header, so it stays in view while scrolling (specs/023-offline-forms US3). */}
      <OfflineNotice />
      <div className="mx-auto flex h-16 w-full max-w-6xl items-center gap-2 px-4 lg:gap-5">
        <Link href="/" className="group me-auto inline-flex min-h-11 shrink-0 items-center rounded-sm lg:me-0">
          <SiteLogo variant="inline" />
        </Link>

        <MainNav className="hidden flex-1 justify-center lg:flex" />

        <SearchBox variant="inline" inputId="header-search" className="hidden xl:flex" />

        <div className="hidden items-center gap-2 lg:flex">
          <LanguageSwitch />
          <HeaderAccount variant="inline" />
        </div>

        <HeaderSearchToggle className="xl:hidden" />

        <HeaderCartLink />

        <MobileMenu className="lg:hidden">
          <LanguageSwitch />
          <HeaderAccount variant="panel" />
        </MobileMenu>
      </div>
    </header>
  );
}
