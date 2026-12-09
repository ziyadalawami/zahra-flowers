"use client";

import { useTranslations } from "next-intl";
import { useEffect } from "react";
import { PageSection } from "@/components/page-section";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { isConnectionError } from "@/lib/connection/connection-rules";

type ErrorPageProps = {
  error: unknown;
  retry: () => void;
};

/**
 * Translated error boundary for every page under a locale (constitution III). It never shows
 * the error's message or stack; the digest links it to the server log.
 *
 * When the store couldn't be reached (specs/023-offline-forms FR-004, FR-005, research R3), the
 * last action may still have gone through, so the page says it can't be confirmed and points to
 * My orders instead of the general message. Server errors keep the general page (FR-012).
 */
export default function LocaleError({ error, retry }: ErrorPageProps) {
  const t = useTranslations("errorPage");
  const connection = typeof navigator !== "undefined" && isConnectionError(error, navigator.onLine);

  useEffect(() => {
    const digest =
      error instanceof Error && "digest" in error ? String((error as { digest: unknown }).digest) : undefined;
    console.error(
      JSON.stringify({ scope: "ui", event: "page error", digest, kind: connection ? "connection" : undefined }),
    );
  }, [error, connection]);

  if (connection) {
    return (
      <PageSection role="alert" title={t("connectionTitle")} body={t("connectionBody")}>
        <Button type="button" onClick={() => retry()}>
          {t("retry")}
        </Button>
        <Button asChild variant="outline">
          <Link href="/orders">{t("myOrders")}</Link>
        </Button>
      </PageSection>
    );
  }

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
