/**
 * Connection rules for forms (specs/023-offline-forms data-model.md "Pure rules").
 * Pure, so they run the same in the browser and in unit tests.
 */

/** A submit is held, and nothing is sent, exactly when the device reports it is offline (research R2). */
export function shouldHoldSubmit(online: boolean): boolean {
  return !online;
}

/**
 * True when an error reaching the error page means the store couldn't be reached (research R3):
 * a `TypeError` with no server `digest` (a failed `fetch`), or any error while the device is offline.
 * Server errors always carry a `digest`, so they keep the general error page (FR-012).
 */
export function isConnectionError(error: unknown, online: boolean): boolean {
  if (!online) return true;
  return error instanceof TypeError && !("digest" in error);
}
