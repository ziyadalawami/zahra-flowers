import { createFormatter } from "next-intl";
import { describe, expect, it } from "vitest";
import type { AppLocale } from "@/i18n/routing";
import { formatStatusTime } from "@/lib/checkout/format";
import type { OrderEmailView } from "@/lib/checkout/order-email-view";
import type { OrderStatusValue, StatusEmailKind } from "@/lib/checkout/order-status";
import { buildOrderConfirmationEmail } from "@/lib/email/templates/order-confirmation";
import { buildOrderStatusEmail } from "@/lib/email/templates/order-status";
import { formatStorePrice } from "@/lib/money";
import arMessages from "../../messages/ar.json";
import enMessages from "../../messages/en.json";

/** specs/014-order-emails contracts/emails.md "orderConfirmation" and "orderStatus". */

const BASE = "https://flowers.example";
const TIME_ZONE = "Asia/Riyadh";
const LOCALES: AppLocale[] = ["en", "ar"];
const MESSAGES = { en: enMessages, ar: arMessages } as const;
const NASTY = "<b>Bold</b> & co";

function view(locale: AppLocale, overrides: Partial<OrderEmailView> = {}): OrderEmailView {
  return {
    locale,
    to: "buyer@example.com",
    customerName: "Sara",
    orderId: "order-1",
    orderNumber: "K7MQ4T9D",
    orderUrl: `${BASE}/${locale}/orders/K7MQ4T9D`,
    placedAt: new Date("2026-11-22T09:30:00Z"),
    currency: "USD",
    subtotalMinor: 9000,
    deliveryFeeMinor: 1500,
    totalMinor: 10500,
    discount: null,
    items: [
      { name: "White Roses", quantity: 1, unitPriceMinor: 4000, lineMinor: 4000 },
      { name: NASTY, quantity: 2, unitPriceMinor: 2500, lineMinor: 5000 },
    ],
    recipient: { name: "Layla Haddad", phone: "+966500000000", isBuyer: false },
    address: { street: "12 Garden Street", area: "Al Olaya", city: "Riyadh", notes: null },
    deliveryDate: "2026-11-25",
    slot: { key: "AFTERNOON", startMinute: 720, endMinute: 960 },
    giftMessage: "Congratulations!",
    payment: { method: "CASH_ON_DELIVERY", status: "UNPAID" },
    ...overrides,
  };
}

const OPTIONS = { timeZone: TIME_ZONE, baseUrl: BASE };

/** Fails if a translation was missing: next-intl prints the key path instead of text. */
function expectNoRawKeys(text: string) {
  expect(text).not.toMatch(/\b(emails|orders|cart|checkout|delivery)\.[a-zA-Z]+\.[a-zA-Z.]+\b/);
  expect(text).not.toMatch(/\{[a-zA-Z]+\}/);
}

describe.each(LOCALES)("order confirmation (%s)", (locale) => {
  const m = MESSAGES[locale];
  const email = buildOrderConfirmationEmail(view(locale), OPTIONS);
  const price = (minor: number) => formatStorePrice(createFormatter({ locale, timeZone: TIME_ZONE }), minor, "USD");

  it("names the order in the subject and is written in the order's language", () => {
    expect(email.subject).toContain("K7MQ-4T9D");
    expect(email.html).toContain(`dir="${locale === "ar" ? "rtl" : "ltr"}"`);
    expect(email.text).toContain(m.emails.orderConfirmation.heading);
    expectNoRawKeys(email.html);
    expectNoRawKeys(email.text);
  });

  it("shows every line, the fee and the total exactly as the site formats them (FR-002, FR-003)", () => {
    for (const minor of [4000, 2500, 5000, 9000, 1500, 10500]) {
      expect(email.text).toContain(price(minor));
    }
    expect(email.text).toContain("White Roses");
    expect(email.html).toContain("&lt;b&gt;Bold&lt;/b&gt; &amp; co");
    expect(email.html).not.toContain("<b>Bold</b>");
  });

  it("shows the recipient, address, date and slot", () => {
    expect(email.text).toContain("Layla Haddad");
    expect(email.html).toContain('<bdi dir="ltr">+966500000000</bdi>');
    expect(email.text).toContain("12 Garden Street");
    expect(email.text).toContain(m.delivery.slots.afternoon);
  });

  it("says who pays on delivery and shows the gift message", () => {
    expect(email.text).toContain(m.emails.orderConfirmation.paymentTitle);
    expect(email.text).toContain(m.checkout.payment.recipientPays.split("{total}")[0]);
    expect(email.text).toContain("Congratulations!");
    const buyer = buildOrderConfirmationEmail(view(locale, { recipient: { name: "Sara", phone: "+966500000001", isBuyer: true } }), OPTIONS);
    expect(buyer.text).toContain(m.checkout.payment.buyerPays.split("{total}")[0]);
  });

  it("says a paid card order has nothing to pay on delivery (specs/015-card-payments R13)", () => {
    const paid = buildOrderConfirmationEmail(view(locale, { payment: { method: "CARD", status: "PAID" } }), OPTIONS);
    expect(paid.text).toContain(m.emails.orderConfirmation.paidOnline);
    expect(paid.text).not.toContain(m.checkout.payment.recipientPays.split("{total}")[0]);
    expect(paid.text).not.toContain(m.checkout.payment.buyerPays.split("{total}")[0]);
    expect(email.text).not.toContain(m.emails.orderConfirmation.paidOnline);
  });

  it("links only to the order, the store and the contact page (FR-016, FR-024)", () => {
    expect(email.links).toEqual([`${BASE}/${locale}/orders/K7MQ4T9D`]);
    const hrefs = [...email.html.matchAll(/href="([^"]+)"/g)].map((match) => match[1]);
    expect(new Set(hrefs)).toEqual(new Set([`${BASE}/${locale}/orders/K7MQ4T9D`, `${BASE}/${locale}`, `${BASE}/${locale}/contact`]));
  });

  it("shows a coupon discount between the subtotal and the fee (specs/018-discount-coupons FR-016)", () => {
    const discounted = buildOrderConfirmationEmail(
      view(locale, { discount: { code: "SPRING15", amountMinor: 1350 }, totalMinor: 9150 }),
      OPTIONS,
    );
    expect(discounted.text).toContain("SPRING15");
    expect(discounted.text).toContain(price(1350));
    expect(discounted.text).toContain(price(9150));
    expectNoRawKeys(discounted.text);
    expect(email.text).not.toContain(m.emails.orderConfirmation.discountLabel.split("(")[0].trim() + " (");
  });

  it("says nothing is due on delivery for a total of 0", () => {
    const free = buildOrderConfirmationEmail(
      view(locale, { deliveryFeeMinor: 0, discount: { code: "ALLFREE", amountMinor: 9000 }, totalMinor: 0 }),
      OPTIONS,
    );
    expect(free.text).toContain(m.checkout.payment.nothingDue);
  });

  it("shows Free delivery for a fee of 0", () => {
    const free = buildOrderConfirmationEmail(view(locale, { deliveryFeeMinor: 0, totalMinor: 9000 }), OPTIONS);
    expect(free.text).toContain(m.cart.summary.freeDelivery);
  });

  it("leaves out the gift message and the slot when there are none", () => {
    const plain = buildOrderConfirmationEmail(view(locale, { giftMessage: null, slot: null }), OPTIONS);
    expect(plain.text).not.toContain(m.emails.orderConfirmation.giftTitle);
    expect(plain.text).not.toContain(m.emails.orderConfirmation.slotLabel);
    expect(plain.text).not.toContain(m.delivery.slots.afternoon);
  });
});

const KINDS: { kind: StatusEmailKind; to: OrderStatusValue }[] = [
  { kind: "preparing", to: "PREPARING" },
  { kind: "outForDelivery", to: "OUT_FOR_DELIVERY" },
  { kind: "delivered", to: "DELIVERED" },
  { kind: "cancelledByCustomer", to: "CANCELLED" },
  { kind: "cancelledByStore", to: "CANCELLED" },
  { kind: "reopened", to: "PREPARING" },
  { kind: "backToPending", to: "PENDING" },
];

const STATUS_KEYS = {
  PENDING: "pending",
  PREPARING: "preparing",
  OUT_FOR_DELIVERY: "outForDelivery",
  DELIVERED: "delivered",
  CANCELLED: "cancelled",
} as const;

describe.each(LOCALES)("order status emails (%s)", (locale) => {
  const m = MESSAGES[locale];
  const changedAt = new Date("2026-11-23T08:15:00Z");
  const time = formatStatusTime(createFormatter({ locale, timeZone: TIME_ZONE }), changedAt, TIME_ZONE);

  it("card orders show whether the payment arrived; cash orders show nothing (specs/015-card-payments R13)", () => {
    const paid = buildOrderStatusEmail(view(locale, { payment: { method: "CARD", status: "PAID" } }), { kind: "preparing", to: "PREPARING", changedAt }, OPTIONS);
    expect(paid.text).toContain(m.emails.orderStatus.paymentPaid);
    const unpaid = buildOrderStatusEmail(view(locale, { payment: { method: "CARD", status: "UNPAID" } }), { kind: "preparing", to: "PREPARING", changedAt }, OPTIONS);
    expect(unpaid.text).toContain(m.emails.orderStatus.paymentNotReceived);
    const cash = buildOrderStatusEmail(view(locale), { kind: "preparing", to: "PREPARING", changedAt }, OPTIONS);
    expect(cash.text).not.toContain(m.emails.orderStatus.paymentLabel + ":");
    expect(cash.text).not.toContain(m.emails.orderStatus.paymentPaid);
    expect(cash.text).not.toContain(m.emails.orderStatus.paymentNotReceived);
  });

  it("a cancelled paid card order promises a refund by hand (FR-018)", () => {
    const paidCard = view(locale, { payment: { method: "CARD", status: "PAID" } });
    const cancelled = buildOrderStatusEmail(paidCard, { kind: "cancelledByCustomer", to: "CANCELLED", changedAt }, OPTIONS);
    expect(cancelled.text).toContain(m.emails.orderStatus.refundNote);
    const unpaid = buildOrderStatusEmail(view(locale, { payment: { method: "CARD", status: "UNPAID" } }), { kind: "cancelledByStore", to: "CANCELLED", changedAt }, OPTIONS);
    expect(unpaid.text).not.toContain(m.emails.orderStatus.refundNote);
  });

  it.each(KINDS)("$kind names the order, the new status and the change time (FR-006, FR-007)", ({ kind, to }) => {
    const email = buildOrderStatusEmail(view(locale), { kind, to, changedAt }, OPTIONS);
    expect(email.subject).toContain("K7MQ-4T9D");
    expect(email.text).toContain(m.orders.status[STATUS_KEYS[to]]);
    expect(email.text).toContain(time);
    expect(email.text).toContain(m.emails.orderStatus[kind].heading);
    expect(email.links).toEqual([`${BASE}/${locale}/orders/K7MQ4T9D`]);
    // No item list, and nothing that could name a staff member.
    expect(email.text).not.toContain("White Roses");
    expectNoRawKeys(email.html);
    expectNoRawKeys(email.text);
  });

  it("gives a store cancellation a contact link, and a customer cancellation none", () => {
    const store = buildOrderStatusEmail(view(locale), { kind: "cancelledByStore", to: "CANCELLED", changedAt }, OPTIONS);
    const own = buildOrderStatusEmail(view(locale), { kind: "cancelledByCustomer", to: "CANCELLED", changedAt }, OPTIONS);
    const contactLink = `href="${BASE}/${locale}/contact" style="color: `;
    expect(store.text).toContain(m.emails.orderStatus.contact);
    expect(store.html.split(contactLink).length).toBe(3); // the paragraph link and the footer link
    expect(own.html.split(contactLink).length).toBe(2); // the footer link only
  });

  it("words a move back to Pending without any cancellation or 'active again' wording", () => {
    const email = buildOrderStatusEmail(view(locale), { kind: "backToPending", to: "PENDING", changedAt }, OPTIONS);
    expect(email.text).not.toContain(m.emails.orderStatus.reopened.heading);
    expect(email.text).not.toContain(m.orders.status.cancelled);
  });

  it("leaves the slot out for an older order", () => {
    const email = buildOrderStatusEmail(view(locale, { slot: null }), { kind: "preparing", to: "PREPARING", changedAt }, OPTIONS);
    expect(email.text).not.toContain(m.emails.orderStatus.slotLabel);
  });
});
