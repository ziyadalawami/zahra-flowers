import type { InputHTMLAttributes, ReactNode } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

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
  };

  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id} className="text-base">
        {label}
      </Label>
      {renderInput ? renderInput(props) : <Input {...props} />}
      {hint ? (
        <p id={hintId} className="text-sm text-muted-foreground">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={errorId} className="text-sm font-medium text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}
