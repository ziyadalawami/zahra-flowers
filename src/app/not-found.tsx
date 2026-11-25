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
      <body className="min-h-dvh antialiased">
        <main className="mx-auto w-full max-w-3xl px-4 py-20 sm:px-6">
          <h1 className="text-4xl text-foreground sm:text-5xl">{t("title")}</h1>
          <p className="mt-4 text-lg text-muted-foreground">{t("description")}</p>
          <a
            href={`/${FALLBACK_LOCALE}`}
            className="label-caps mt-8 inline-flex min-h-11 items-center rounded-full bg-primary px-6 text-primary-foreground transition-colors duration-150 hover:bg-secondary-foreground"
          >
            {t("backHome")}
          </a>
        </main>
      </body>
    </html>
  );
}
