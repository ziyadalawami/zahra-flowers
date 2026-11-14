"use client";

import { useEffect, useRef, type ReactNode } from "react";

type FormAlertProps = {
  /** Changes on every failed submission, so focus moves here each time. */
  focusKey: unknown;
  message: string;
  /**
   * Announce `message` to screen readers only, while `children` show a visual version (a
   * ticking countdown would otherwise be re-announced every second).
   */
  messageForScreenReadersOnly?: boolean;
  /** Next-step links or buttons (FR-027: say what the user can do next). */
  children?: ReactNode;
};

/** Form-level error at the top of a form (contracts/ui-auth.md "Form errors"). */
export function FormAlert({
  focusKey,
  message,
  messageForScreenReadersOnly = false,
  children,
}: FormAlertProps) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    ref.current?.focus();
  }, [focusKey]);

  return (
    <div
      ref={ref}
      role="alert"
      tabIndex={-1}
      className="flex flex-col gap-3 rounded border border-red-200 bg-red-50 p-4 text-red-900"
    >
      <p className={messageForScreenReadersOnly ? "sr-only" : "font-medium"}>{message}</p>
      {children ? <div className="flex flex-col gap-2 text-sm">{children}</div> : null}
    </div>
  );
}
