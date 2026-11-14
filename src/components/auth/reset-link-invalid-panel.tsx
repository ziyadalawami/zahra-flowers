import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { AUTH_LINK_CLASSES, AuthPanel } from "./auth-panel";

/** Shown for a used, replaced, expired or malformed reset link (FR-024). */
export function ResetLinkInvalidPanel() {
  const t = useTranslations("auth");
  return (
    <AuthPanel heading={t("resetPassword.invalidHeading")} body={t("errors.linkInvalid")}>
      <Link href="/forgot-password" className={AUTH_LINK_CLASSES}>
        {t("resetPassword.requestNew")}
      </Link>
    </AuthPanel>
  );
}
