import type { ComponentProps, Ref } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { FieldError, type FieldState } from "./field-parts";

/**
 * Labelled text inputs with a hint and an error, shared by the checkout details form and the saved
 * address form (specs/009-user-profile T010). Uncontrolled: values come in as `defaultValue`.
 */

type TextFieldProps = {
  label: string;
  name: string;
  field: FieldState;
  hint?: string;
  inputRef?: Ref<HTMLInputElement>;
} & Pick<ComponentProps<"input">, "type" | "inputMode" | "autoComplete" | "dir" | "readOnly">;

export function TextField({ label, name, field, hint, inputRef, ...inputProps }: TextFieldProps) {
  const hintId = hint ? `${field.id}-hint` : undefined;
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={field.id}>{label}</Label>
      <Input
        ref={inputRef}
        id={field.id}
        name={name}
        defaultValue={field.defaultValue}
        aria-invalid={field.error ? true : undefined}
        aria-describedby={[hintId, field.error ? field.errorId : undefined].filter(Boolean).join(" ") || undefined}
        {...inputProps}
      />
      {hint ? (
        <p id={hintId} className="text-sm text-muted-foreground">
          {hint}
        </p>
      ) : null}
      <FieldError id={field.errorId} error={field.error} />
    </div>
  );
}

export function TextAreaField({ label, name, field, hint }: { label: string; name: string; field: FieldState; hint?: string }) {
  const hintId = hint ? `${field.id}-hint` : undefined;
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={field.id}>{label}</Label>
      <Textarea
        id={field.id}
        name={name}
        dir="auto"
        rows={3}
        defaultValue={field.defaultValue}
        aria-invalid={field.error ? true : undefined}
        aria-describedby={[hintId, field.error ? field.errorId : undefined].filter(Boolean).join(" ") || undefined}
      />
      {hint ? (
        <p id={hintId} className="text-sm text-muted-foreground">
          {hint}
        </p>
      ) : null}
      <FieldError id={field.errorId} error={field.error} />
    </div>
  );
}
