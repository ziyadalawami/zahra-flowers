"use client";

import { useTranslations } from "next-intl";
import { useEffect } from "react";
import { PageSection } from "@/components/page-section";
import { Button } from "@/components/ui/button";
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
    <PageSection role="alert" title={t("title")} body={t("body")}>
      <Button type="button" onClick={() => retry()}>
        {t("retry")}
      </Button>
      <Button asChild variant="outline">
        <Link href="/">{t("backHome")}</Link>
      </Button>
    </PageSection>
  );
}
