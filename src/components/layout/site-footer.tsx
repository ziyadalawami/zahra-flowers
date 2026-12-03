import { getFormatter, getTranslations } from "next-intl/server";
import { BloomMark } from "@/components/brand/botanical-marks";
import { Link } from "@/i18n/navigation";
import { env } from "@/lib/env";
import { formatSlotTime, formatYear } from "@/lib/locale-format";
import { NAV_ITEMS } from "@/lib/nav-items";
import { STORE_CONTACT } from "@/lib/store-contact";
import { NavLink } from "./nav-link";

/**
 * Shared footer (001 FR-004; redesign 2026-11-25; centred at every width since 2026-12-02, board
 * option 4a): soft, light and uncrowded, with no block of colour. The page's cream warms into the
 * faintest blush toward the foot. One centred column, the same on phones and desktops: the petal
 * mark, a one-line tagline, the main links (heading font, current page rose and underlined, like
 * the header), the studio's email, district and hours in one quiet line, and the copyright line.
 * Under them the name, the page's own word alone ("Zahra" or "زهرة"), set very large in a rose that
 * fades into the blush, sinks past the foot of the page.
 */
export async function SiteFooter() {
  const t = await getTranslations();
  const format = await getFormatter();
  // Locale-aware year in store time, Western digits (specs/019-admin-customers-formatting R8).
  const year = formatYear(format, new Date(), env.STORE_TIME_ZONE);
  const hours = t("contact.hoursValue", {
    open: formatSlotTime(format, STORE_CONTACT.hours.openMinute),
    close: formatSlotTime(format, STORE_CONTACT.hours.closeMinute),
  });

  return (
    <footer className="relative isolate mt-auto overflow-hidden bg-gradient-to-b from-background from-25% to-secondary">
      <div className="mx-auto flex w-full max-w-6xl flex-col items-center px-4 pt-20 text-center sm:px-6 lg:pt-16">
        <BloomMark className="size-8 shrink-0 text-primary" />
        <p className="mt-4 font-display text-3xl leading-snug text-foreground sm:text-[2.25rem] lg:text-[1.875rem] [&_em]:font-normal [&_em]:text-primary [&:lang(ar)_em]:font-medium">
          {t.rich("footer.tagline", { em: (chunks) => <em>{chunks}</em> })}
        </p>
        <nav aria-label={t("footer.footerNavigation")} className="mt-6">
          <ul className="flex flex-wrap justify-center gap-x-3 lg:gap-x-5">
            {NAV_ITEMS.map((item) => (
              <li key={item.href}>
                <NavLink href={item.href} tone="display" className="px-2">
                  {t(`nav.${item.labelKey}`)}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
        {/* The studio in one quiet line (fictional details, shared with Contact). */}
        <address className="mt-5 flex flex-col items-center gap-x-3 text-sm text-muted-foreground not-italic sm:flex-row sm:flex-wrap sm:justify-center sm:gap-y-1">
          <a
            href={`mailto:${STORE_CONTACT.email}`}
            className="inline-flex min-h-11 items-center underline-offset-4 transition-colors duration-150 hover:text-primary hover:underline sm:min-h-0"
          >
            {STORE_CONTACT.email}
          </a>
          <span aria-hidden="true" className="hidden size-1 rounded-full bg-primary/40 sm:block" />
          <span>{t("contact.districtValue")}</span>
          <span aria-hidden="true" className="hidden size-1 rounded-full bg-primary/40 sm:block" />
          <span className="whitespace-nowrap">{hours}</span>
        </address>
        <div className="mt-4 flex flex-col items-center gap-x-3 gap-y-1 text-[0.8125rem] text-muted-foreground sm:flex-row sm:flex-wrap sm:justify-center">
          <p className="break-words">{t("footer.copyright", { year })}</p>
          <span aria-hidden="true" className="hidden size-1 rounded-full bg-primary/40 sm:block" />
          <p>{t("footer.madeWith")}</p>
          <span aria-hidden="true" className="hidden size-1 rounded-full bg-primary/40 sm:block" />
          <Link
            href="/privacy"
            className="inline-flex min-h-11 items-center underline-offset-4 transition-colors duration-150 hover:text-primary hover:underline sm:min-h-0"
          >
            {t("footer.privacy")}
          </Link>
        </div>
      </div>

      {/* The name set very large, in the page's own language only: the last thing on every page,
          fading into the blush as it sinks past the foot. Decorative; the logo and the copyright
          line name the store. */}
      <p
        aria-hidden="true"
        className="-mb-[0.22em] mt-8 px-[0.12em] text-center font-display text-[18.5vw] leading-[1.25] tracking-[-0.03em] whitespace-nowrap select-none lg:-mb-[0.34em] lg:mt-4 lg:text-[20rem] lg:tracking-[-0.04em] [&:lang(ar)]:tracking-normal"
      >
        <span className="bg-gradient-to-b from-primary/35 via-primary/12 to-primary/0 bg-clip-text text-transparent">
          {t("common.logoWord")}
        </span>
      </p>
    </footer>
  );
}
