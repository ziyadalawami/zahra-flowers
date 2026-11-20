import { getTranslations } from "next-intl/server";
import type { SavedAddress } from "../../../generated/prisma/client";
import { SavedAddressCard } from "./saved-address-card";

/**
 * The saved addresses, already sorted default first, then newest first (specs/009-user-profile
 * FR-013), or the empty state (US2-1).
 */
export async function SavedAddressList({ addresses }: { addresses: SavedAddress[] }) {
  const t = await getTranslations("account.addresses");
  if (addresses.length === 0) {
    return <p className="text-muted-foreground">{t("empty")}</p>;
  }
  return (
    <ul aria-label={t("listLabel")} className="flex flex-col gap-4">
      {addresses.map((address) => (
        <SavedAddressCard key={address.id} address={address} />
      ))}
    </ul>
  );
}
