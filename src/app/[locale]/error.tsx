"use client";

import { useTranslations } from "next-intl";
import { useEffect } from "react";
import { Link } from "@/i18n/navigation";

type ErrorPageProps = {
  error: unknown;
  retry: () => void;
};

/**
 * Translated error boundary for every page under a locale (constitution III). It never shows
 * the error's message or stack; the digest links it to the server log.
 */
export default function LocaleError({ error, retry }: ErrorPageProps) {
  const t = useTranslations("errorPage");

  useEffect(() => {
    const digest =
      error instanceof Error && "digest" in error ? String((error as { digest: unknown }).digest) : undefined;
    console.error(JSON.stringify({ scope: "ui", event: "page error", digest }));
  }, [error]);

  return (
    <section role="alert" className="mx-auto w-full max-w-3xl px-4 py-12 sm:py-16 lg:py-24">
      <h1 className="text-3xl font-semibold tracking-tight text-ink break-words sm:text-4xl">
        {t("title")}
      </h1>
      <p className="mt-4 text-lg leading-relaxed text-muted break-words">{t("body")}</p>
      <div className="mt-8 flex flex-wrap gap-3">
        <button
          type="button"
          onClick={() => retry()}
          className="inline-flex min-h-11 items-center rounded bg-brand px-5 font-medium text-white hover:opacity-90"
        >
          {t("retry")}
        </button>
        <Link
          href="/"
          className="inline-flex min-h-11 items-center rounded border border-brand px-5 font-medium text-brand hover:bg-brand-soft"
        >
          {t("backHome")}
        </Link>
      </div>
    </section>
  );
}
