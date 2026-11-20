/**
 * Messages the account page shows after an address action redirected to it
 * (specs/009-user-profile data-model.md `accountNoticeParam`). Anything else in `?notice=` is
 * ignored.
 */
export const ACCOUNT_NOTICES = [
  "addressAdded",
  "addressUpdated",
  "addressDeleted",
  "addressDeletedNewDefault",
  "missing",
] as const;

export type AccountNotice = (typeof ACCOUNT_NOTICES)[number];

export function parseAccountNotice(value: unknown): AccountNotice | undefined {
  return typeof value === "string" && (ACCOUNT_NOTICES as readonly string[]).includes(value)
    ? (value as AccountNotice)
    : undefined;
}
