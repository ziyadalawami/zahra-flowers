import { describe, expect, it } from "vitest";
import { addressFormValues, type SavedAddressLike } from "@/lib/account/address-rules";
import { chooseCheckoutAddress } from "@/lib/checkout/saved-address-choice";

// specs/009-user-profile research R6: the checkout form's starting values and selected address.

function address(id: string, overrides: Partial<SavedAddressLike> = {}): SavedAddressLike {
  return {
    id,
    label: null,
    recipientName: `Recipient ${id}`,
    recipientPhone: "0501234567",
    addressStreet: `${id} Street`,
    addressArea: "Al Olaya",
    addressCity: "Riyadh",
    addressNotes: null,
    isDefault: false,
    createdAt: new Date("2026-11-01T10:00:00Z"),
    ...overrides,
  };
}

const home = address("home", { isDefault: true });
const office = address("office");
const ADDRESSES = [home, office];

const DRAFT = {
  recipientName: "Someone Else",
  recipientPhone: "0559999999",
  recipientIsBuyer: "",
  addressStreet: "9 Other Road",
  addressArea: "Al Malqa",
  addressCity: "Riyadh",
  addressNotes: "",
  deliveryDate: "2026-11-25",
  giftMessage: "Happy new home!",
};

describe("chooseCheckoutAddress", () => {
  it("pre-selects and fills the default address on a first visit (US3-1)", () => {
    const choice = chooseCheckoutAddress({ param: undefined, draft: null, addresses: ADDRESSES });
    expect(choice).toEqual({ defaults: addressFormValues(home), selected: "home", addressSource: "saved" });
  });

  it("keeps the draft when returning from the summary (FR-018)", () => {
    const choice = chooseCheckoutAddress({ param: undefined, draft: DRAFT, addresses: ADDRESSES });
    expect(choice.defaults).toEqual(DRAFT);
    expect(choice.selected).toBe("new");
    expect(choice.addressSource).toBe("new");
  });

  it("selects the saved address a draft matches exactly", () => {
    const draft = { ...DRAFT, ...addressFormValues(office) };
    expect(chooseCheckoutAddress({ param: undefined, draft, addresses: ADDRESSES }).selected).toBe("office");
  });

  it("uses an explicit own address but keeps the draft's date and gift message (US3-10)", () => {
    const choice = chooseCheckoutAddress({ param: "office", draft: DRAFT, addresses: ADDRESSES });
    expect(choice.defaults).toEqual({ ...addressFormValues(office), deliveryDate: DRAFT.deliveryDate, giftMessage: DRAFT.giftMessage });
    expect(choice.selected).toBe("office");
    expect(choice.addressSource).toBe("saved");
  });

  it("clears the recipient and address for a new address, keeping date and gift message", () => {
    const choice = chooseCheckoutAddress({ param: "new", draft: DRAFT, addresses: ADDRESSES });
    expect(choice).toEqual({
      defaults: { deliveryDate: DRAFT.deliveryDate, giftMessage: DRAFT.giftMessage },
      selected: "new",
      addressSource: "new",
    });
  });

  it("ignores an id that isn't one of the customer's addresses", () => {
    const choice = chooseCheckoutAddress({ param: "someoneelses", draft: null, addresses: ADDRESSES });
    expect(choice.selected).toBe("home");
  });

  it("starts empty and new with no addresses and no draft (US3-6)", () => {
    expect(chooseCheckoutAddress({ param: undefined, draft: null, addresses: [] })).toEqual({
      defaults: {},
      selected: "new",
      addressSource: "new",
    });
  });
});
