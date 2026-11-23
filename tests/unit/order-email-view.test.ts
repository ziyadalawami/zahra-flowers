import { describe, expect, it } from "vitest";
import { buildOrderEmailView, orderEmailLocale, type OrderEmailRow } from "@/lib/checkout/order-email-view";

/** specs/014-order-emails data-model.md "Email language for an order" and "Order email view". */

describe("orderEmailLocale (FR-009)", () => {
  it.each([
    ["en", "ar", "en"],
    ["ar", "en", "ar"],
    [null, "ar", "ar"],
    [null, "en", "en"],
    [null, "fr", "en"],
    [null, null, "en"],
    ["xx", "ar", "ar"],
  ] as const)("order %s, account %s → %s", (orderLocale, userLocale, expected) => {
    expect(orderEmailLocale(orderLocale, userLocale)).toBe(expected);
  });
});

export const SAMPLE_ROW: OrderEmailRow = {
  id: "order-1",
  orderNumber: "K7MQ4T9D",
  locale: "ar",
  currency: "USD",
  subtotalMinor: 9000,
  deliveryFeeMinor: 0,
  totalMinor: 9000,
  discountMinor: 0,
  couponCode: null,
  recipientName: "Layla Haddad",
  recipientPhone: "+966500000000",
  recipientIsBuyer: false,
  addressStreet: "12 Garden Street",
  addressArea: "Al Olaya",
  addressCity: "Riyadh",
  addressNotes: null,
  deliveryDate: new Date("2026-11-25T00:00:00Z"),
  deliverySlot: "AFTERNOON",
  slotStartMinute: 720,
  slotEndMinute: 960,
  giftMessage: "Congratulations!",
  placedAt: new Date("2026-11-22T09:30:00Z"),
  paymentMethod: "CASH_ON_DELIVERY",
  paymentStatus: "UNPAID",
  items: [
    { nameEn: "Peony Cloud", nameAr: "سحابة الفاوانيا", unitPriceMinor: 2500, quantity: 2, position: 2 },
    { nameEn: "White Roses", nameAr: "ورود بيضاء", unitPriceMinor: 4000, quantity: 1, position: 1 },
  ],
  user: { email: "buyer@example.com", name: "Sara", locale: "en" },
};

describe("buildOrderEmailView", () => {
  it("uses the order's language, its copied names and its stored amounts", () => {
    const view = buildOrderEmailView(SAMPLE_ROW, { baseUrl: "https://flowers.example/" });
    expect(view.locale).toBe("ar");
    expect(view.to).toBe("buyer@example.com");
    expect(view.orderUrl).toBe("https://flowers.example/ar/orders/K7MQ4T9D");
    expect(view.items).toEqual([
      { name: "ورود بيضاء", quantity: 1, unitPriceMinor: 4000, lineMinor: 4000 },
      { name: "سحابة الفاوانيا", quantity: 2, unitPriceMinor: 2500, lineMinor: 5000 },
    ]);
    expect(view.totalMinor).toBe(9000);
    expect(view.deliveryDate).toBe("2026-11-25");
    expect(view.slot).toEqual({ key: "AFTERNOON", startMinute: 720, endMinute: 960 });
    expect(view.payment).toEqual({ method: "CASH_ON_DELIVERY", status: "UNPAID" });
  });

  it("falls back to the sign-up language and English names for older orders", () => {
    const view = buildOrderEmailView({ ...SAMPLE_ROW, locale: null }, { baseUrl: "https://flowers.example" });
    expect(view.locale).toBe("en");
    expect(view.items[0].name).toBe("White Roses");
    expect(view.orderUrl).toBe("https://flowers.example/en/orders/K7MQ4T9D");
  });

  it("leaves the slot out for an order placed before slots existed", () => {
    const view = buildOrderEmailView(
      { ...SAMPLE_ROW, deliverySlot: null, slotStartMinute: null, slotEndMinute: null },
      { baseUrl: "https://flowers.example" },
    );
    expect(view.slot).toBeNull();
  });
});
