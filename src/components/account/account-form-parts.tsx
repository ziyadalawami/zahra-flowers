"use client";

import { CircleAlertIcon, CircleCheckIcon, LoaderCircleIcon } from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";

/**
 * Small pieces shared by the account forms (specs/009-user-profile contracts/ui-account.md
 * "General rules"): a submit button with a pending state, and the form-level error and success
 * messages, which take focus once per answer (`focusKey` is the action state's nonce).
 */

export function AccountSubmitButton({
  label,
  pendingLabel,
  variant = "default",
  name,
  value,
  ariaLabel,
  size = "lg",
}: {
  label: string;
  pendingLabel: string;
  variant?: "default" | "outline" | "destructive" | "ghost";
  name?: string;
  value?: string;
  ariaLabel?: string;
  size?: "lg" | "default" | "sm";
}) {
  const { pending } = useFormStatus();
  return (
    <Button
      type="submit"
      size={size}
      variant={variant}
      name={name}
      value={value}
      aria-label={ariaLabel}
      disabled={pending}
      aria-busy={pending}
      className="w-full whitespace-normal sm:w-auto sm:self-start"
    >
      {pending ? <LoaderCircleIcon strokeWidth={1.25} className="animate-spin" aria-hidden="true" /> : null}
      {pending ? pendingLabel : label}
    </Button>
  );
}

function useFocusOnChange<T extends HTMLElement>(focusKey: unknown) {
  const ref = useRef<T>(null);
  useEffect(() => {
    if (focusKey !== undefined) ref.current?.focus();
  }, [focusKey]);
  return ref;
}

/** A form-level error (`role="alert"`), focused when it appears (FR-025). */
export function AccountFormError({ focusKey, children }: { focusKey: unknown; children: ReactNode }) {
  const ref = useFocusOnChange<HTMLDivElement>(focusKey);
  return (
    <Alert ref={ref} tabIndex={-1} role="alert" variant="destructive">
      <CircleAlertIcon strokeWidth={1.25} aria-hidden="true" />
      <AlertDescription>{children}</AlertDescription>
    </Alert>
  );
}

/** A success or information message (`role="status"`), focused when it appears. */
export function AccountStatus({ focusKey, children }: { focusKey?: unknown; children: ReactNode }) {
  const ref = useFocusOnChange<HTMLDivElement>(focusKey);
  return (
    <Alert ref={ref} tabIndex={-1} role="status" className="border-success/40">
      <CircleCheckIcon strokeWidth={1.25} className="text-success" aria-hidden="true" />
      <AlertDescription className="text-foreground">{children}</AlertDescription>
    </Alert>
  );
}
