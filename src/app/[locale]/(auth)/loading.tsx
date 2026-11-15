"use client";

import { useTranslations } from "next-intl";
import { Spinner } from "@/components/auth/spinner";

/** Shown while an auth page renders on the server (constitution III). */
export default function AuthLoading() {
  const t = useTranslations("auth");
  return (
    <div role="status" className="flex min-h-64 items-center justify-center gap-3 text-muted-foreground">
      <Spinner className="size-5 text-primary" />
      <span>{t("loading")}</span>
    </div>
  );
}
