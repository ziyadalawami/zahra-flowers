import { ChevronRightIcon, KeyRoundIcon, MapPinIcon, UserRoundIcon } from "lucide-react";
import { getTranslations } from "next-intl/server";

const SECTIONS = [
  { id: "details", icon: UserRoundIcon },
  { id: "addresses", icon: MapPinIcon },
  { id: "password", icon: KeyRoundIcon },
] as const;

/**
 * The My account page's contents (redesign 2026-11-25): one row per section (personal details,
 * saved addresses, change password), each a plain link to its `#id`, so the sections further
 * down are found at a glance and work without JavaScript. On wide screens it stays in view beside
 * the forms; on phones it sits above them. A Google-only account's password row reads "Password",
 * like its section (specs/021-google-login FR-022).
 */
export async function AccountSectionNav({ passwordSet = true }: { passwordSet?: boolean }) {
  const t = await getTranslations("account");
  return (
    <nav aria-label={t("sectionsLabel")} className="lg:sticky lg:top-[calc(6rem+var(--offline-notice-height,0px))]">
      <ul className="flex flex-col divide-y divide-border rounded-md border border-border bg-card">
        {SECTIONS.map(({ id, icon: Icon }) => (
          <li key={id}>
            <a
              href={`#${id}`}
              className="group flex min-h-14 items-center gap-3 px-4 text-foreground transition-colors duration-150 hover:text-primary"
            >
              <Icon aria-hidden="true" strokeWidth={1.25} className="size-5 shrink-0 text-primary" />
              <span className="flex-1">
                {id === "password" && !passwordSet ? t("password.setHeading") : t(`${id}.heading`)}
              </span>
              <ChevronRightIcon
                aria-hidden="true"
                strokeWidth={1.25}
                className="size-4 shrink-0 text-muted-foreground transition-transform duration-150 group-hover:translate-x-0.5 rtl:-scale-x-100 rtl:group-hover:-translate-x-0.5"
              />
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
