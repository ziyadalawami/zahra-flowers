"use client";

import { useFormStatus } from "react-dom";
import { Button } from "@/components/ui/button";
import { Spinner } from "./spinner";

type SubmitButtonProps = {
  label: string;
  pendingLabel: string;
  /** Extra reason to keep the button disabled, e.g. a resend countdown. */
  disabled?: boolean;
  variant?: "primary" | "secondary";
};

const VARIANTS = {
  primary: "default",
  secondary: "outline",
} as const;

/**
 * Submit button with a pending state (FR-029): while the form submits it is disabled, shows a
 * spinner and pending text, and is `aria-busy`, which also blocks a second submission.
 */
export function SubmitButton({ label, pendingLabel, disabled = false, variant = "primary" }: SubmitButtonProps) {
  const { pending } = useFormStatus();
  return (
    <Button
      type="submit"
      size="lg"
      variant={VARIANTS[variant]}
      disabled={pending || disabled}
      aria-busy={pending}
      className="w-full whitespace-normal disabled:cursor-not-allowed"
    >
      {pending ? <Spinner /> : null}
      <span>{pending ? pendingLabel : label}</span>
    </Button>
  );
}
