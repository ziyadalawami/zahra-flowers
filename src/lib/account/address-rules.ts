/**
 * Pure saved-address rules (specs/009-user-profile data-model.md "Pure rules", research R3, R6).
 * No Prisma or Next imports, so they are unit-tested directly; `address-store.ts` applies them
 * inside one locked transaction.
 */

/** At most 10 saved addresses per account (FR-011). */
export const SAVED_ADDRESS_LIMIT = 10;

/** The fields every rule here needs; a `SavedAddress` row satisfies it. */
export type SavedAddressLike = {
  id: string;
  label: string | null;
  recipientName: string;
  recipientPhone: string;
  addressStreet: string;
  addressArea: string;
  addressCity: string;
  addressNotes: string | null;
  isDefault: boolean;
  createdAt: Date;
};

export function canAddAddress(count: number): boolean {
  return count < SAVED_ADDRESS_LIMIT;
}

/** The first saved address becomes the default (FR-012, US2-2). */
export function isDefaultForNew(count: number): boolean {
  return count === 0;
}

function newestFirst(a: SavedAddressLike, b: SavedAddressLike): number {
  const byTime = b.createdAt.getTime() - a.createdAt.getTime();
  if (byTime !== 0) return byTime;
  return a.id < b.id ? 1 : a.id > b.id ? -1 : 0;
}

/** Default first, then newest first by `createdAt`, ties by `id` descending (FR-013). */
export function sortSavedAddresses<T extends SavedAddressLike>(list: readonly T[]): T[] {
  return [...list].sort((a, b) => {
    if (a.isDefault !== b.isDefault) return a.isDefault ? -1 : 1;
    return newestFirst(a, b);
  });
}

/** After the default is deleted, the newest remaining address becomes the default (FR-012, US2-6). */
export function nextDefaultAfterDelete<T extends SavedAddressLike>(remaining: readonly T[]): T | null {
  if (remaining.length === 0) return null;
  return [...remaining].sort(newestFirst)[0];
}

/** The six recipient and address fields as checkout form text. */
export type AddressFormValues = {
  recipientName: string;
  recipientPhone: string;
  addressStreet: string;
  addressArea: string;
  addressCity: string;
  addressNotes: string;
};

/** A saved address as checkout form values (research R6). */
export function addressFormValues(address: SavedAddressLike): AddressFormValues {
  return {
    recipientName: address.recipientName,
    recipientPhone: address.recipientPhone,
    addressStreet: address.addressStreet,
    addressArea: address.addressArea,
    addressCity: address.addressCity,
    addressNotes: address.addressNotes ?? "",
  };
}

/** Line endings and surrounding spaces don't make two addresses different. */
function normalize(value: string | null | undefined): string {
  return (value ?? "").replace(/\r\n?/g, "\n").trim();
}

/**
 * The first saved address whose six recipient/address fields equal `values` after the same
 * trimming the checkout form applies, or null. The label is ignored (research R6). Values are
 * compared as stored, so a phone must already be normalized (draft values always are).
 */
export function matchSavedAddress<T extends SavedAddressLike>(
  values: Partial<Record<keyof AddressFormValues, string | null>>,
  list: readonly T[],
): T | null {
  const keys: (keyof AddressFormValues)[] = [
    "recipientName",
    "recipientPhone",
    "addressStreet",
    "addressArea",
    "addressCity",
    "addressNotes",
  ];
  return (
    list.find((address) => {
      const saved = addressFormValues(address);
      return keys.every((key) => normalize(saved[key]) === normalize(values[key]));
    }) ?? null
  );
}
