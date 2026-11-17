/**
 * Result of every admin Server Action (specs/008-admin-panel contracts/routes.md "Server
 * Actions"). Serializable; messages and field errors are translation keys, never text.
 * Logged-out and stale-admin posts are redirected by `authorizeAdminAction`, so there is no
 * `reauth` state.
 */
export type AdminActionStatus =
  | "idle"
  | "success"
  | "invalid"
  | "confirm"
  | "stale"
  | "deleted"
  | "unchanged"
  | "forbidden"
  | "error";

/** Typed values echoed back after a failed submit (FR-009): strings, lists of strings, flags. */
export type AdminFormValue = string | boolean | string[] | Record<string, string | boolean>[];
export type AdminFormValues = Record<string, AdminFormValue>;

export type AdminActionState<Data = Record<string, string>> = {
  status: AdminActionStatus;
  /** Unique per answer, so a repeated identical result still moves focus. */
  nonce?: string;
  /** Field name → translation key (under `admin.errors` unless the component says otherwise). */
  fieldErrors?: Record<string, string>;
  /** Interpolation values for field errors that name a limit. */
  values?: AdminFormValues;
  /** Action-specific results: `fileId`, `previewUrl`, `currentStatus`, `productName`… */
  data?: Data;
};

export const INITIAL_ADMIN_ACTION_STATE: AdminActionState = { status: "idle" };

export function withAdminNonce<Data>(state: AdminActionState<Data>): AdminActionState<Data> {
  return state.status === "idle" ? state : { ...state, nonce: crypto.randomUUID() };
}
