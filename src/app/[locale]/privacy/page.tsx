import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import { PageIntro } from "@/components/page-intro";
import { resolveLocale } from "@/i18n/resolve-locale";
import { env } from "@/lib/env";
import { formatDate } from "@/lib/locale-format";
import { buildPageMetadata } from "@/lib/page-metadata";

type PageProps = { params: Promise<{ locale: string }> };

type SectionId = "demo" | "collect" | "use" | "share" | "google" | "cookies" | "keep";

const SECTIONS: readonly SectionId[] = ["demo", "collect", "use", "share", "google", "cookies", "keep"];

/** When the text below last changed; update it with the messages. */
const LAST_UPDATED = new Date("2026-12-03T12:00:00Z");

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const locale = await resolveLocale(params);
  const t = await getTranslations({ locale, namespace: "privacy" });
  return buildPageMetadata({
    title: t("title"),
    description: t("description"),
    href: "/privacy",
  });
}

/**
 * Privacy (deployment, 2026-12-03): what the store keeps and who helps handle it, linked from the
 * footer. Google asks for it before a login app can be published. Words only, so it opens with
 * the text-only `PageIntro`.
 */
export default async function PrivacyPage({ params }: PageProps) {
  await resolveLocale(params);
  const t = await getTranslations("privacy");
  const format = await getFormatter();

  return (
    <>
      <PageIntro
        id="privacy-title"
        slot="privacy-intro"
        title={t.rich("heading", { em: (chunks) => <em>{chunks}</em> })}
        body={t("body")}
      />
      <div className="mx-auto w-full max-w-6xl px-4 pb-24 sm:px-6 sm:pb-32">
        <div className="max-w-2xl border-t border-foreground/15">
          {SECTIONS.map((id) => (
            <section key={id} aria-labelledby={`privacy-${id}`} className="border-b border-foreground/15 py-8">
              <h2 id={`privacy-${id}`} className="font-display text-2xl font-light leading-tight text-foreground sm:text-[1.75rem]">
                {t(`sections.${id}.title`)}
              </h2>
              <p className="mt-3 text-base leading-relaxed text-muted-foreground sm:text-lg">
                {t(`sections.${id}.body`)}
              </p>
            </section>
          ))}
          <p className="mt-8 text-sm text-muted-foreground">
            {t("updated", { date: formatDate(format, LAST_UPDATED, env.STORE_TIME_ZONE) })}
          </p>
        </div>
      </div>
    </>
  );
}
