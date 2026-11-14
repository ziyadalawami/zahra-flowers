"use client";

import { useFormStatus } from "react-dom";
import { Spinner } from "./spinner";

type SubmitButtonProps = {
  label: string;
  pendingLabel: string;
  /** Extra reason to keep the button disabled, e.g. a resend countdown. */
  disabled?: boolean;
  variant?: "primary" | "secondary";
};

const VARIANTS = {
  primary: "bg-brand text-white hover:opacity-90",
  secondary: "border border-brand text-brand hover:bg-brand-soft",
} as const;

/**
 * Submit button with a pending state (FR-029): while the form submits it is disabled, shows a
 * spinner and pending text, and is `aria-busy`, which also blocks a second submission.
 */
export function SubmitButton({ label, pendingLabel, disabled = false, variant = "primary" }: SubmitButtonProps) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending || disabled}
      aria-busy={pending}
      className={`inline-flex min-h-11 w-full items-center justify-center gap-2 rounded px-5 font-medium disabled:cursor-not-allowed disabled:opacity-60 ${VARIANTS[variant]}`}
    >
      {pending ? <Spinner /> : null}
      <span>{pending ? pendingLabel : label}</span>
    </button>
  );
}
