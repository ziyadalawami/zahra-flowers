import type { Metadata } from "next";
import { NextIntlClientProvider } from "next-intl";
import { getTranslations } from "next-intl/server";
import { Amiri, Cinzel, Cormorant_Garamond, Mulish, Tajawal } from "next/font/google";
import type { ReactNode } from "react";
import { CartProvider } from "@/components/cart/cart-provider";
import { SiteFooter } from "@/components/layout/site-footer";
import { SiteHeader } from "@/components/layout/site-header";
import { WishlistProvider } from "@/components/wishlist/wishlist-provider";
import { getDirection } from "@/i18n/locale-config";
import { resolveLocale } from "@/i18n/resolve-locale";
import { routing } from "@/i18n/routing";
import { env } from "@/lib/env";
import "../globals.css";

// Typefaces (specs/003-design-system research R9, revised 2026-11-15): soft, light body faces
// and classical display faces, close in spirit to the design references.
const latinFont = Mulish({
  subsets: ["latin"],
  variable: "--font-latin",
  display: "swap",
});

const arabicFont = Tajawal({
  subsets: ["arabic"],
  weight: ["300", "400", "500", "700"],
  variable: "--font-arabic",
  display: "swap",
});

// Headings.
const latinDisplayFont = Cormorant_Garamond({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-display-latin",
  display: "swap",
});

const arabicDisplayFont = Amiri({
  subsets: ["arabic"],
  weight: ["400", "700"],
  variable: "--font-display-arabic",
  display: "swap",
});

// Engraved capitals for the logo, hero titles, and small labels (Latin only; Arabic has no
// capitals and uses its display face there).
const latinCapsFont = Cinzel({
  subsets: ["latin"],
  weight: ["400", "500"],
  variable: "--font-caps-latin",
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

  return (
    <html
      lang={locale}
      dir={getDirection(locale)}
      className={`${latinFont.variable} ${arabicFont.variable} ${latinDisplayFont.variable} ${arabicDisplayFont.variable} ${latinCapsFont.variable}`}
    >
      <body className="flex min-h-dvh flex-col antialiased">
        <a
          href="#main-content"
          className="sr-only rounded-sm bg-primary px-4 py-2 text-primary-foreground focus:not-sr-only focus:fixed focus:start-4 focus:top-4 focus:z-50"
        >
          {t("skipToContent")}
        </a>
        <NextIntlClientProvider>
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
            </WishlistProvider>
          </CartProvider>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
