import type { InputHTMLAttributes, ReactNode } from "react";

export const INPUT_CLASSES =
  "block min-h-11 w-full min-w-0 rounded border border-line bg-surface px-3 py-2 text-ink placeholder:text-muted focus-visible:border-brand aria-[invalid=true]:border-red-700";

type FormFieldProps = {
  id: string;
  label: string;
  /** Translated error text shown next to the field (FR-027). */
  error?: string;
  /** Translated help text, e.g. the password rules (FR-004). */
  hint?: string;
  /** Replaces the default `<input>`, e.g. a password field with a toggle. */
  renderInput?: (inputProps: InputHTMLAttributes<HTMLInputElement>) => ReactNode;
} & Omit<InputHTMLAttributes<HTMLInputElement>, "id" | "className">;

/**
 * Label + input + hint + error, wired for screen readers (contracts/ui-auth.md "Forms"):
 * the input gets `aria-invalid` and `aria-describedby` pointing at the hint and error.
 */
export function FormField({ id, label, error, hint, renderInput, ...inputProps }: FormFieldProps) {
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(" ") || undefined;

  const props: InputHTMLAttributes<HTMLInputElement> = {
    ...inputProps,
    id,
    "aria-invalid": error ? true : undefined,
    "aria-describedby": describedBy,
    className: INPUT_CLASSES,
  };

  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="font-medium text-ink">
        {label}
      </label>
      {renderInput ? renderInput(props) : <input {...props} />}
      {hint ? (
        <p id={hintId} className="text-sm text-muted">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={errorId} className="text-sm font-medium text-red-700">
          {error}
        </p>
      ) : null}
    </div>
  );
}
