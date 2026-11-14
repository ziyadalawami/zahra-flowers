"use client";

import { useLocale } from "next-intl";
import { useActionState, useMemo } from "react";
import type { AppLocale } from "@/i18n/routing";
import { INITIAL_ACTION_STATE, type ActionState } from "@/lib/auth/action-state";

type AuthAction = (locale: AppLocale, previous: ActionState, formData: FormData) => Promise<ActionState>;

/**
 * `useActionState` for auth forms. The Server Action is bound to the page's locale (the server
 * validates it again) and passed directly, so forms also work before hydration.
 */
export function useAuthAction(action: AuthAction) {
  const locale = useLocale();
  const boundAction = useMemo(() => action.bind(null, locale), [action, locale]);
  return useActionState<ActionState, FormData>(boundAction, INITIAL_ACTION_STATE);
}
