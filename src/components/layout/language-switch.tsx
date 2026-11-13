"use client";

import { useLocale, useTranslations } from "next-intl";
import { useLinkStatus } from "next/link";
import { getOtherLocale } from "@/i18n/locale-config";
import { Link, usePathname } from "@/i18n/navigation";

type LanguageSwitchProps = { className?: string };

/**
 * One link labelled with the other language's own name (clarification Q4, FR-010).
 * It keeps the visitor on the equivalent page. next-intl writes the remembered-language
 * cookie on click (FR-012).
 */
export function LanguageSwitch({ className }: LanguageSwitchProps) {
  const locale = useLocale();
  const pathname = usePathname();
  const t = useTranslations("languageSwitch");
  const otherLocale = getOtherLocale(locale);

  return (
    <Link
      href={pathname}
      locale={otherLocale}
      lang={otherLocale}
      hrefLang={otherLocale}
      aria-label={t("switchTo")}
      className={`inline-flex min-h-11 items-center gap-2 rounded px-2 font-medium text-ink transition-colors hover:text-brand ${className ?? ""}`}
    >
      <span>{t("label")}</span>
      <PendingIndicator />
    </Link>
  );
}

/** Loading feedback while the switch navigates (constitution Principle III). */
function PendingIndicator() {
  const { pending } = useLinkStatus();
  return (
    <span
      aria-hidden="true"
      className={`inline-block size-3 animate-spin rounded-full border-2 border-current border-e-transparent transition-opacity ${pending ? "opacity-100" : "opacity-0"}`}
    />
  );
}
