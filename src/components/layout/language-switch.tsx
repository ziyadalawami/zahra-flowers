"use client";

import { useLocale, useTranslations } from "next-intl";
import { useLinkStatus } from "next/link";
import { useState } from "react";
import { getOtherLocale } from "@/i18n/locale-config";
import { Link, usePathname } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";
import { cn } from "@/lib/utils";

type LanguageSwitchProps = { className?: string };

/**
 * A two-way switch, "EN | عربي", whose rose thumb sits on the current language. The whole switch is
 * one link to the other language (clarification Q4, FR-010): clicking anywhere slides the thumb
 * across and keeps the visitor on the equivalent page. next-intl writes the remembered-language
 * cookie on click (FR-012).
 *
 * The order is fixed (English first) in both directions, so the switch never jumps sides when
 * the page turns right to left.
 */
export function LanguageSwitch({ className }: LanguageSwitchProps) {
  const locale = useLocale();
  const pathname = usePathname();
  const t = useTranslations("languageSwitch");
  const otherLocale = getOtherLocale(locale);
  const [isSwitching, setIsSwitching] = useState(false);
  const thumbLocale = isSwitching ? otherLocale : locale;
  const thumbIndex = routing.locales.indexOf(thumbLocale);

  return (
    <Link
      href={pathname}
      locale={otherLocale}
      lang={otherLocale}
      hrefLang={otherLocale}
      aria-label={t("switchTo")}
      onClick={() => setIsSwitching(true)}
      className={cn(
        "group relative inline-flex min-h-11 w-fit items-center rounded-md border border-border bg-card/70 p-1 text-sm font-medium transition-colors hover:border-primary/40",
        className,
      )}
      // Physical order on purpose: the same switch in both languages.
      dir="ltr"
    >
      <Thumb index={thumbIndex} />
      {routing.locales.map((code) => (
        <span
          key={code}
          lang={code}
          aria-hidden="true"
          className={cn(
            "relative z-10 inline-flex h-9 w-11 items-center justify-center rounded-sm transition-colors duration-200",
            code === thumbLocale
              ? "text-primary-foreground"
              : "text-muted-foreground group-hover:text-primary",
            // Re-resolve the font for the span's own language (globals.css switches it by :lang).
            "font-sans",
          )}
        >
          {t(`short.${code}`)}
        </span>
      ))}
    </Link>
  );
}

/** The sliding rose thumb; it breathes while the other language loads (Principle III). */
function Thumb({ index }: { index: number }) {
  const { pending } = useLinkStatus();
  return (
    <span
      aria-hidden="true"
      className={cn(
        "absolute inset-y-1 start-1 w-11 rounded-sm bg-primary transition-transform duration-200 ease-out",
        index === 1 ? "translate-x-full" : "translate-x-0",
        pending && "animate-pulse",
      )}
    />
  );
}
