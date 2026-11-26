"use client";

import { useTranslations } from "next-intl";
import type { GoogleErrorKey, GoogleLoginFrom } from "@/lib/auth/google-rules";
import { AuthDivider } from "./auth-divider";
import { FormAlert } from "./form-alert";
import { GoogleLoginButton } from "./google-login-button";

export type GoogleLoginOptions = {
  /** Why the last Google login failed (`?google=`), shown above the button (FR-020). */
  error?: GoogleErrorKey;
};

type GoogleLoginSectionProps = GoogleLoginOptions & {
  from: GoogleLoginFrom;
  next: string;
  wishlistProduct?: string;
};

/**
 * The top of the login and sign-up cards (specs/021-google-login clarification 1): a Google
 * failure message if there is one, the Google button, then the "or" divider before the email form.
 */
export function GoogleLoginSection({ from, next, wishlistProduct, error }: GoogleLoginSectionProps) {
  const t = useTranslations("auth.google.errors");
  return (
    <div className="flex flex-col gap-6">
      {error ? <FormAlert focusKey={error} message={t(error)} /> : null}
      <GoogleLoginButton from={from} next={next} wishlistProduct={wishlistProduct} />
      <AuthDivider />
    </div>
  );
}
