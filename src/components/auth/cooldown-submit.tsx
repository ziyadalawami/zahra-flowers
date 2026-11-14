"use client";

import type { ActionState } from "@/lib/auth/action-state";
import { Cooldown } from "./cooldown";
import { FormAlert } from "./form-alert";
import { SubmitButton } from "./submit-button";
import { useErrorText } from "./use-error-text";

type CooldownSubmitProps = {
  state: ActionState;
  label: string;
  pendingLabel: string;
  variant?: "primary" | "secondary";
};

/**
 * Submit button for forms that send an email (contracts/ui-auth.md `resendTooSoon`). After a
 * "too soon" answer it shows a live "Please wait {n} seconds" alert and stays disabled until 0.
 * Screen readers hear the wait once, not every second.
 */
export function CooldownSubmit({ state, label, pendingLabel, variant }: CooldownSubmitProps) {
  const errorText = useErrorText();
  const seconds =
    state.status === "error" && state.formError === "resendTooSoon" ? (state.retryAfterSeconds ?? 0) : 0;

  if (seconds <= 0) {
    return <SubmitButton label={label} pendingLabel={pendingLabel} variant={variant} />;
  }

  return (
    <Cooldown key={state.nonce} seconds={seconds}>
      {(remaining) => (
        <>
          {remaining > 0 ? (
            <FormAlert
              focusKey={state.nonce}
              message={errorText("resendTooSoon", seconds)}
              messageForScreenReadersOnly
            >
              <p aria-hidden="true" className="text-base font-medium">
                {errorText("resendTooSoon", remaining)}
              </p>
            </FormAlert>
          ) : null}
          <SubmitButton
            label={label}
            pendingLabel={pendingLabel}
            disabled={remaining > 0}
            variant={variant}
          />
        </>
      )}
    </Cooldown>
  );
}
