import type { Metadata, Viewport } from "next";
import { NextIntlClientProvider } from "next-intl";
import { getMessages, getTranslations } from "next-intl/server";
import { Alexandria, IBM_Plex_Sans, IBM_Plex_Sans_Arabic } from "next/font/google";
import type { ReactNode } from "react";
import { CartProvider } from "@/components/cart/cart-provider";
import { OfflineSubmitGuard } from "@/components/connection/offline-submit-guard";
import { OfflineSubmitToast } from "@/components/connection/offline-submit-toast";
import { ProductPhotoWarmup } from "@/components/catalog/product-photo-warmup";
import { SiteFooter } from "@/components/layout/site-footer";
import { SiteHeader } from "@/components/layout/site-header";
import { WishlistProvider } from "@/components/wishlist/wishlist-provider";
import { CLIENT_NAMESPACES, pickMessages } from "@/i18n/client-messages";
import { getDirection } from "@/i18n/locale-config";
import { COLOR_TOKENS } from "@/lib/design-tokens";
import { ENTRANCE_GATE_SCRIPT } from "@/lib/entrance-gate";
import { resolveLocale } from "@/i18n/resolve-locale";
import { routing } from "@/i18n/routing";
import { env } from "@/lib/env";
import "../globals.css";

// Typefaces (specs/003-design-system research R9; brand round 2026-11-27, "twin script"): one
// family draws both scripts in each role, so English and Arabic pages read as one design.
// Alexandria (Latin and Arabic) sets headings, the logo and the twin words; IBM Plex Sans and
// IBM Plex Sans Arabic set the text.
const latinFont = IBM_Plex_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-latin",
  display: "swap",
});

// Not preloaded (mobile-perf 2026-11-30): a preload can't follow the locale, so every English
// page paid for all four Arabic weights (136 KB). Its unicode-range still fetches it as soon as
// Arabic text is on the page, and the size-adjusted fallback keeps that swap from moving the text.
const arabicFont = IBM_Plex_Sans_Arabic({
  subsets: ["arabic"],
  weight: ["300", "400", "500", "600"],
  variable: "--font-arabic",
  display: "swap",
  preload: false,
});

// Headings, the logo, the hero and the twin words, in both scripts.
const displayFont = Alexandria({
  subsets: ["latin", "arabic"],
  weight: ["300", "400", "500"],
  variable: "--font-display-face",
  display: "swap",
});

// Refresh statically generated pages daily so time-based text (footer year) stays current.
export const revalidate = 86400;

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

type LocaleLayoutProps = {
  children: ReactNode;
  params: Promise<{ locale: string }>;
};

/** The phone's browser bar takes the page's cream, so it reads as part of the header. */
export const viewport: Viewport = {
  themeColor: COLOR_TOKENS.find((token) => token.name === "background")?.hex,
};

export async function generateMetadata({
  params,
}: Omit<LocaleLayoutProps, "children">): Promise<Metadata> {
  const locale = await resolveLocale(params);
  const t = await getTranslations({ locale });
  // No `alternates` here: hreflang links are page-level only (contracts/routes.md).
  return {
    // The public site origin, so link preview images get absolute URLs (004 research R17).
    metadataBase: new URL(env.BETTER_AUTH_URL),
    title: {
      template: t("metadata.titleTemplate"),
      default: t("common.storeName"),
    },
    description: t("metadata.defaultDescription"),
  };
}

export default async function LocaleLayout({ children, params }: LocaleLayoutProps) {
  const locale = await resolveLocale(params);
  const t = await getTranslations({ locale, namespace: "common" });
  // Only the text client components use goes to the browser (client-messages.ts).
  const clientMessages = pickMessages(await getMessages({ locale }), CLIENT_NAMESPACES);

  return (
    <html
      lang={locale}
      dir={getDirection(locale)}
      className={`${latinFont.variable} ${arabicFont.variable} ${displayFont.variable}`}
      // The opening gate below adds and removes two data attributes on <html> before hydration.
      suppressHydrationWarning
    >
      <head>
        {/* Holds the page openings until their fonts and photo are ready (entrance-gate.ts). It must
            run before the first paint, so it is inline and blocking; it is a few hundred bytes. */}
        <script dangerouslySetInnerHTML={{ __html: ENTRANCE_GATE_SCRIPT }} />
      </head>
      <body className="flex min-h-dvh flex-col antialiased">
        <a
          href="#main-content"
          className="sr-only rounded-sm bg-primary px-4 py-2 text-primary-foreground focus:not-sr-only focus:fixed focus:start-4 focus:top-4 focus:z-50"
        >
          {t("skipToContent")}
        </a>
        <NextIntlClientProvider messages={clientMessages}>
          {/* Holds every form while offline, so the page and its values stay (specs/023-offline-forms). */}
          <OfflineSubmitGuard />
          {/* Cart count and notices (specs/006-shopping-cart research R2): read in the browser,
              so the layout never reads cookies and pages stay static. */}
          <CartProvider>
            {/* Saved hearts (specs/016-wishlist research R2), also read in the browser. */}
            <WishlistProvider>
              <SiteHeader />
              <main id="main-content" className="flex-1">
                {children}
              </main>
              <SiteFooter />
              {/* Why a form didn't send while offline, in the cart's toast corner (specs/023-offline-forms). */}
              <OfflineSubmitToast />
              <ProductPhotoWarmup />
            </WishlistProvider>
          </CartProvider>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
