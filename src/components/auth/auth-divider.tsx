import { useTranslations } from "next-intl";

/**
 * The "or" between the Google button and the email form (specs/021-google-login contracts/ui.md).
 * The lines are decoration; the word is read as plain text. Logical layout only, so it reads the
 * same in both directions.
 */
export function AuthDivider() {
  const t = useTranslations("auth.google");
  return (
    <div className="flex items-center gap-4" data-slot="auth-divider">
      <span aria-hidden="true" className="h-px flex-1 bg-border" />
      <span className="label-caps text-muted-foreground">{t("or")}</span>
      <span aria-hidden="true" className="h-px flex-1 bg-border" />
    </div>
  );
}
