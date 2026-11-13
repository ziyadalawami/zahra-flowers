import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";

/**
 * Localized 404 page (FR-008). Rendered inside the `[locale]` layout, so the shared
 * header and footer appear and the language/direction match the URL.
 */
export default async function LocaleNotFound() {
  const t = await getTranslations("notFound");

  return (
    <section className="mx-auto w-full max-w-3xl px-4 py-12 sm:py-16 lg:py-24">
      <h1 className="text-3xl font-semibold tracking-tight text-ink break-words sm:text-4xl">
        {t("title")}
      </h1>
      <p className="mt-4 text-lg leading-relaxed text-muted break-words">
        {t("description")}
      </p>
      <div className="mt-8 flex flex-wrap gap-3">
        <Link
          href="/"
          className="inline-flex min-h-11 items-center rounded bg-brand px-5 font-medium text-white hover:opacity-90"
        >
          {t("backHome")}
        </Link>
        <Link
          href="/shop"
          className="inline-flex min-h-11 items-center rounded border border-brand px-5 font-medium text-brand hover:bg-brand-soft"
        >
          {t("goToShop")}
        </Link>
      </div>
    </section>
  );
}
