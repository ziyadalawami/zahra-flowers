"use client";

import { createTranslator } from "next-intl";
import { useEffect, useState } from "react";
import { PageSection } from "@/components/page-section";
import { Button } from "@/components/ui/button";
import { getDirection } from "@/i18n/locale-config";
import { routing, type AppLocale } from "@/i18n/routing";
import "./globals.css";

type GlobalErrorProps = {
  error: unknown;
  retry: () => void;
};

type ErrorPageText = { title: string; body: string; retry: string; backHome: string };

/** The locale from the address, as the proxy sets it (`/en/...` or `/ar/...`). */
function localeFromPath(): AppLocale {
  const segment = window.location.pathname.split("/")[1];
  return routing.locales.find((locale) => locale === segment) ?? routing.defaultLocale;
}

/**
 * Last-resort error page for a failure in the locale layout itself, which `[locale]/error.tsx`
 * can't catch (UX audit 2026-11-30). It replaces the whole document, so there is no
 * next-intl provider: the page loads only its language's message file, and only once an error has
 * happened, so the messages never weigh on the normal bundle. Until they arrive the page shows
 * the garden background and nothing else. Like `[locale]/error.tsx`, it never shows the error's
 * message or stack.
 */
export default function GlobalError({ error, retry }: GlobalErrorProps) {
  const [locale, setLocale] = useState<AppLocale>(routing.defaultLocale);
  const [text, setText] = useState<ErrorPageText | null>(null);

  useEffect(() => {
    const digest =
      error instanceof Error && "digest" in error ? String((error as { digest: unknown }).digest) : undefined;
    console.error(JSON.stringify({ scope: "ui", event: "global error", digest }));
  }, [error]);

  useEffect(() => {
    const current = localeFromPath();
    let cancelled = false;
    void (current === "ar" ? import("../../messages/ar.json") : import("../../messages/en.json")).then(
      (module) => {
        if (cancelled) return;
        const t = createTranslator({ locale: current, messages: module.default, namespace: "errorPage" });
        setLocale(current);
        setText({ title: t("title"), body: t("body"), retry: t("retry"), backHome: t("backHome") });
      },
    );
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <html lang={locale} dir={getDirection(locale)}>
      <body className="min-h-dvh antialiased">
        {text ? (
          <>
            <title>{text.title}</title>
            <main>
              <PageSection role="alert" title={text.title} body={text.body}>
                <Button type="button" onClick={() => retry()}>
                  {text.retry}
                </Button>
                <Button asChild variant="outline">
                  <a href={`/${locale}`}>{text.backHome}</a>
                </Button>
              </PageSection>
            </main>
          </>
        ) : null}
      </body>
    </html>
  );
}
