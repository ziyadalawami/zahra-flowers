"use client";

import { useTranslations } from "next-intl";
import { retryAfterMinutes } from "@/lib/auth/throttle";
import type { AuthErrorKey } from "@/lib/auth/schemas";

/** Translates an `auth.errors.*` key, filling in the numbers some messages need. */
export function useErrorText() {
  const t = useTranslations("auth.errors");
  return (key: AuthErrorKey, retryAfterSeconds = 0): string => {
    switch (key) {
      case "tooManyAttempts":
        return t("tooManyAttempts", { minutes: retryAfterMinutes(retryAfterSeconds) });
      case "resendTooSoon":
        return t("resendTooSoon", { seconds: Math.max(0, Math.ceil(retryAfterSeconds)) });
      default:
        return t(key);
    }
  };
}
