"use client";

import { useTranslations } from "next-intl";
import { AuthDivider } from "@/components/auth/auth-divider";
import { GoogleButtonView } from "@/components/auth/google-login-button";

/**
 * The Google button (normal and pending) and the "or" divider, as they sit at the top of the
 * login and sign-up cards (specs/021-google-login contracts/ui.md). Plain buttons: nothing posts.
 */
export function GoogleLoginSample() {
  const t = useTranslations("auth.google");
  return (
    <div className="flex max-w-md flex-col gap-6 rounded-md border border-border bg-card p-6">
      <GoogleButtonView type="button" label={t("login")} pendingLabel={t("pending")} />
      <GoogleButtonView type="button" pending label={t("login")} pendingLabel={t("pending")} />
      <AuthDivider />
    </div>
  );
}
