"use client";

import { useLocale } from "next-intl";
import { useActionState } from "react";
import { INITIAL_ACTION_STATE, type ActionState } from "@/lib/auth/action-state";

type AuthAction = (previous: ActionState, formData: FormData) => Promise<ActionState>;

/**
 * `useActionState` for auth forms. The Server Action is passed straight through, never bound:
 * a `.bind()`-bound action posted before hydration leaves React's server renderer waiting forever
 * (specs/020-roles-security-hardening FR-036). Each form sends `locale` as a hidden field instead,
 * and the server validates it.
 */
export function useAuthAction(action: AuthAction) {
  const locale = useLocale();
  const [state, formAction, pending] = useActionState<ActionState, FormData>(action, INITIAL_ACTION_STATE);
  return [state, formAction, pending, locale] as const;
}
