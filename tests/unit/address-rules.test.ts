import { describe, expect, it } from "vitest";
import {
  SAVED_ADDRESS_LIMIT,
  addressFormValues,
  canAddAddress,
  matchSavedAddress,
  isDefaultForNew,
  nextDefaultAfterDelete,
  sortSavedAddresses,
  type SavedAddressLike,
} from "@/lib/account/address-rules";

let counter = 0;
function address(overrides: Partial<SavedAddressLike> = {}): SavedAddressLike {
  counter += 1;
  return {
    id: `c${String(counter).padStart(4, "0")}`,
    label: null,
    recipientName: "Sara",
    recipientPhone: "0501234567",
    addressStreet: "12 Rose Street",
    addressArea: "Al Olaya",
    addressCity: "Riyadh",
    addressNotes: null,
    isDefault: false,
    createdAt: new Date("2026-11-01T10:00:00Z"),
    ...overrides,
  };
}

describe("address limit and first default (specs/009-user-profile FR-011, FR-012)", () => {
  it("allows at most 10 addresses", () => {
    expect(SAVED_ADDRESS_LIMIT).toBe(10);
    expect(canAddAddress(0)).toBe(true);
    expect(canAddAddress(9)).toBe(true);
    expect(canAddAddress(10)).toBe(false);
    expect(canAddAddress(11)).toBe(false);
  });

  it("makes only the first address the default", () => {
    expect(isDefaultForNew(0)).toBe(true);
    expect(isDefaultForNew(1)).toBe(false);
    expect(isDefaultForNew(9)).toBe(false);
  });
});

describe("list order (FR-013)", () => {
  it("puts the default first, then the newest first", () => {
    const old = address({ createdAt: new Date("2026-11-01T10:00:00Z") });
    const newer = address({ createdAt: new Date("2026-11-03T10:00:00Z") });
    const middle = address({ createdAt: new Date("2026-11-02T10:00:00Z"), isDefault: true });
    expect(sortSavedAddresses([old, newer, middle]).map((a) => a.id)).toEqual([middle.id, newer.id, old.id]);
  });

  it("breaks equal times by id, descending, and doesn't change the input", () => {
    const at = new Date("2026-11-05T10:00:00Z");
    const a = address({ id: "ca", createdAt: at });
    const b = address({ id: "cb", createdAt: at });
    const input = [a, b];
    expect(sortSavedAddresses(input).map((x) => x.id)).toEqual(["cb", "ca"]);
    expect(input.map((x) => x.id)).toEqual(["ca", "cb"]);
  });
});

describe("default after deleting the default (FR-012, US2-6)", () => {
  it("is null when nothing remains", () => {
    expect(nextDefaultAfterDelete([])).toBeNull();
  });

  it("is the newest remaining address", () => {
    const old = address({ createdAt: new Date("2026-11-01T10:00:00Z") });
    const newest = address({ createdAt: new Date("2026-11-09T10:00:00Z") });
    const middle = address({ createdAt: new Date("2026-11-05T10:00:00Z") });
    expect(nextDefaultAfterDelete([old, newest, middle])?.id).toBe(newest.id);
  });

  it("breaks equal times by id, descending", () => {
    const at = new Date("2026-11-05T10:00:00Z");
    expect(nextDefaultAfterDelete([address({ id: "ca", createdAt: at }), address({ id: "cb", createdAt: at })])?.id).toBe("cb");
  });
});

describe("matching checkout values to a saved address (research R6)", () => {
  const home = address({ label: "Home", addressNotes: "Gate B" });
  const office = address({ label: "Office", addressStreet: "1 Office Park" });

  it("turns an address into form values, with no notes as an empty string", () => {
    expect(addressFormValues(office)).toEqual({
      recipientName: "Sara",
      recipientPhone: "0501234567",
      addressStreet: "1 Office Park",
      addressArea: "Al Olaya",
      addressCity: "Riyadh",
      addressNotes: "",
    });
  });

  it("finds the address whose six fields match, ignoring the label and surrounding spaces", () => {
    expect(matchSavedAddress({ ...addressFormValues(office), addressStreet: " 1 Office Park " }, [home, office])?.id).toBe(office.id);
    expect(matchSavedAddress(addressFormValues(home), [home, office])?.id).toBe(home.id);
  });

  it("treats null and empty notes as equal", () => {
    expect(matchSavedAddress({ ...addressFormValues(office), addressNotes: null }, [office])?.id).toBe(office.id);
  });

  it("returns null when any field differs", () => {
    expect(matchSavedAddress({ ...addressFormValues(home), recipientPhone: "0509999999" }, [home, office])).toBeNull();
    expect(matchSavedAddress({ ...addressFormValues(home), addressNotes: "Gate C" }, [home])).toBeNull();
    expect(matchSavedAddress({}, [home])).toBeNull();
  });
});
