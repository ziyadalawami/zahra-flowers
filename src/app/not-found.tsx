import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { routing } from "@/i18n/routing";
import "./globals.css";

/**
 * Fallback 404 for requests that never reach a valid `[locale]` segment.
 * The root layout is a pass-through, so this renders its own document.
 */
const FALLBACK_LOCALE = routing.defaultLocale;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations({ locale: FALLBACK_LOCALE, namespace: "notFound" });
  return { title: t("title") };
}

export default async function RootNotFound() {
  const t = await getTranslations({ locale: FALLBACK_LOCALE, namespace: "notFound" });

  return (
    <html lang={FALLBACK_LOCALE} dir="ltr">
      <body className="antialiased">
        <main className="mx-auto w-full max-w-3xl px-4 py-16">
          <h1 className="text-3xl font-semibold text-ink">{t("title")}</h1>
          <p className="mt-4 text-lg text-muted">{t("description")}</p>
          <a
            href={`/${FALLBACK_LOCALE}`}
            className="mt-8 inline-flex min-h-11 items-center rounded bg-brand px-5 font-medium text-white"
          >
            {t("backHome")}
          </a>
        </main>
      </body>
    </html>
  );
}
