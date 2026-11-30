"use client";

import { useLocale, useTranslations } from "next-intl";
import { useLinkStatus } from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { getOtherLocale } from "@/i18n/locale-config";
import { Link, usePathname } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";
import { cn } from "@/lib/utils";
import { useMenuPrefetch } from "./menu-prefetch";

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
  // The query (search and filters) is read in a child inside Suspense, so pages stay static;
  // the fallback is the same switch without it (specs/005-shop-discovery research R10).
  return (
    <Suspense fallback={<SwitchLink className={className} query={undefined} />}>
      <SwitchLinkWithQuery className={className} />
    </Suspense>
  );
}

function SwitchLinkWithQuery({ className }: LanguageSwitchProps) {
  const searchParams = useSearchParams();
  const query: Record<string, string[]> = {};
  for (const key of new Set(searchParams.keys())) {
    query[key] = searchParams.getAll(key);
  }
  return <SwitchLink className={className} query={Object.keys(query).length > 0 ? query : undefined} />;
}

function SwitchLink({
  className,
  query,
}: LanguageSwitchProps & { query: Record<string, string[]> | undefined }) {
  const locale = useLocale();
  const pathname = usePathname();
  const t = useTranslations("languageSwitch");
  const prefetch = useMenuPrefetch();
  const otherLocale = getOtherLocale(locale);
  const [isSwitching, setIsSwitching] = useState(false);
  const thumbLocale = isSwitching ? otherLocale : locale;
  const thumbIndex = routing.locales.indexOf(thumbLocale);

  return (
    <Link
      prefetch={prefetch}
      href={query ? { pathname, query } : pathname}
      locale={otherLocale}
      lang={otherLocale}
      hrefLang={otherLocale}
      onClick={() => setIsSwitching(true)}
      className={cn(
        "group relative inline-flex min-h-11 w-fit items-center rounded-md bg-muted p-1 text-sm font-medium transition-colors",
        className,
      )}
      // Physical order on purpose: the same switch in both languages.
      dir="ltr"
    >
      {/* The name is hidden text, not aria-label: the visible "EN | عربي" is a picture of the two
          languages, and an aria-label that differs from visible text fails WCAG 2.5.3. */}
      <span className="sr-only">{t("switchTo")}</span>
      <Thumb index={thumbIndex} />
      {routing.locales.map((code) => (
        <span
          key={code}
          lang={code}
          aria-hidden="true"
          className={cn(
            "relative z-10 inline-flex h-9 w-11 items-center justify-center rounded-md transition-colors duration-200",
            code === thumbLocale
              ? "text-primary"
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

/** The sliding thumb: a white tile raised on the soft track (brand round 2026-11-27, quieter than a rose fill); it breathes while the other language loads (Principle III). */
function Thumb({ index }: { index: number }) {
  const { pending } = useLinkStatus();
  return (
    <span
      aria-hidden="true"
      className={cn(
        "absolute inset-y-1 start-1 w-11 rounded-[0.375rem] bg-card shadow-[0_1px_3px_rgb(51_40_42/0.14)] transition-transform duration-200 ease-out",
        index === 1 ? "translate-x-full" : "translate-x-0",
        pending && "animate-pulse",
      )}
    />
  );
}
