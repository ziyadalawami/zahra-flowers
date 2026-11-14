"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { FormField } from "./form-field";

type PasswordFieldProps = {
  id: string;
  name: string;
  label: string;
  autoComplete: "new-password" | "current-password";
  error?: string;
  hint?: string;
  minLength?: number;
  maxLength?: number;
};

/**
 * Password input with a show/hide toggle (FR-005, contracts/ui-auth.md). It never takes a
 * default value, so a rejected form always clears the password (FR-028).
 */
export function PasswordField({ id, label, error, hint, ...inputProps }: PasswordFieldProps) {
  const t = useTranslations("auth.fields");
  const [visible, setVisible] = useState(false);

  return (
    <FormField
      id={id}
      label={label}
      error={error}
      hint={hint}
      required
      dir="ltr"
      {...inputProps}
      renderInput={(props) => (
        <div className="flex items-stretch gap-2">
          <input {...props} type={visible ? "text" : "password"} />
          <button
            type="button"
            aria-pressed={visible}
            aria-controls={id}
            onClick={() => setVisible((value) => !value)}
            className="inline-flex min-h-11 shrink-0 items-center rounded border border-line px-3 text-sm font-medium text-ink hover:border-brand hover:text-brand"
          >
            {visible ? t("hidePassword") : t("showPassword")}
          </button>
        </div>
      )}
    />
  );
}
