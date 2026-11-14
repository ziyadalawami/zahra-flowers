import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { AUTH_LINK_CLASSES, AuthPanel } from "@/components/auth/auth-panel";
import { ResendVerificationForm } from "@/components/auth/resend-verification-form";
import { Link } from "@/i18n/navigation";
import { resolveLocale } from "@/i18n/resolve-locale";
import { verifyEmailToken } from "@/lib/auth/verify";
import { buildPageMetadata } from "@/lib/page-metadata";

type PageProps = { params: Promise<{ locale: string; token: string }> };

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const locale = await resolveLocale(params);
  const { token } = await params;
  const t = await getTranslations({ locale, namespace: "auth.verifyEmail" });
  return buildPageMetadata({
    title: t("title"),
    description: t("description"),
    href: `/verify-email/${encodeURIComponent(token)}`,
    noIndex: true,
    noReferrer: true,
  });
}

/**
 * Verifies the email link on load and shows the result (US1, FR-008–FR-010). An expired or
 * invalid link offers a new one; a bad token is a 200 page, not a 404, so the user can recover.
 */
export default async function VerifyEmailPage({ params }: PageProps) {
  const locale = await resolveLocale(params);
  const { token } = await params;
  const t = await getTranslations({ locale, namespace: "auth.verifyEmail" });
  const result = await verifyEmailToken(token);

  const loginLink = (labelKey: "logIn" | "backToLogin") => (
    <Link href="/login" className={AUTH_LINK_CLASSES}>
      {t(labelKey)}
    </Link>
  );

  switch (result.kind) {
    case "verified":
      return (
        <AuthPanel heading={t("verifiedHeading")} body={t("verifiedBody")}>
          {loginLink("logIn")}
        </AuthPanel>
      );
    case "alreadyVerified":
      return (
        <AuthPanel heading={t("alreadyVerifiedHeading")} body={t("alreadyVerifiedBody")}>
          {loginLink("logIn")}
        </AuthPanel>
      );
    case "expired":
      return (
        <AuthPanel heading={t("expiredHeading")} body={t("expiredBody")}>
          <ResendVerificationForm
            email={result.email}
            showEmailField
            submitLabelKey="submitNewLink"
            variant="primary"
          />
          {loginLink("backToLogin")}
        </AuthPanel>
      );
    case "invalid":
      return (
        <AuthPanel heading={t("invalidHeading")} body={t("invalidBody")}>
          <ResendVerificationForm showEmailField submitLabelKey="submitNewLink" variant="primary" />
          {loginLink("backToLogin")}
        </AuthPanel>
      );
  }
}
