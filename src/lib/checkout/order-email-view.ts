import { hasLocale } from "next-intl";
import { routing, type AppLocale } from "@/i18n/routing";
import { utcDateToIsoDate, type IsoDate } from "./delivery-date";
import type { PaymentMethodValue, PaymentStatusValue } from "@/lib/payments/payment-rules";
import type { DeliverySlotKeyValue } from "./delivery-slots";

/**
 * The data an order email shows, and the language it is written in (specs/014-order-emails
 * data-model.md "Order email view", research R2, R10). Pure: no Next, Prisma or environment, so
 * it is unit-tested directly.
 */

/** The order's language, then the customer's sign-up language, then English (014 FR-009). */
export function orderEmailLocale(orderLocale: string | null, userLocale: string | null): AppLocale {
  if (hasLocale(routing.locales, orderLocale)) return orderLocale;
  if (hasLocale(routing.locales, userLocale)) return userLocale;
  return routing.defaultLocale;
}

/** The row `readOrderForEmail` returns (order-email-store.ts). */
export type OrderEmailRow = {
  id: string;
  orderNumber: string;
  locale: string | null;
  currency: string;
  subtotalMinor: number;
  deliveryFeeMinor: number;
  totalMinor: number;
  /** specs/018-discount-coupons: 0 and null for orders without a coupon. */
  discountMinor: number;
  couponCode: string | null;
  recipientName: string;
  recipientPhone: string;
  recipientIsBuyer: boolean;
  addressStreet: string;
  addressArea: string;
  addressCity: string;
  addressNotes: string | null;
  deliveryDate: Date;
  deliverySlot: DeliverySlotKeyValue | null;
  slotStartMinute: number | null;
  slotEndMinute: number | null;
  giftMessage: string | null;
  placedAt: Date;
  paymentMethod: PaymentMethodValue;
  paymentStatus: PaymentStatusValue;
  items: { nameEn: string; nameAr: string; unitPriceMinor: number; quantity: number; position: number }[];
  user: { email: string; name: string; locale: string | null };
};

export type OrderEmailView = {
  locale: AppLocale;
  to: string;
  customerName: string;
  orderId: string;
  /** Stored form ("K7MQ4T9D"); templates show it as "K7MQ-4T9D". */
  orderNumber: string;
  orderUrl: string;
  placedAt: Date;
  currency: string;
  subtotalMinor: number;
  deliveryFeeMinor: number;
  totalMinor: number;
  /** The coupon discount, or null without one (specs/018-discount-coupons FR-016). */
  discount: { code: string; amountMinor: number } | null;
  items: { name: string; quantity: number; unitPriceMinor: number; lineMinor: number }[];
  recipient: { name: string; phone: string; isBuyer: boolean };
  address: { street: string; area: string; city: string; notes: string | null };
  deliveryDate: IsoDate;
  /** Null for orders placed before slots existed (specs/012-delivery-slots-fee). */
  slot: { key: DeliverySlotKeyValue; startMinute: number; endMinute: number } | null;
  giftMessage: string | null;
  /** How the order is paid, for the payment wording (specs/015-card-payments research R13). */
  payment: { method: PaymentMethodValue; status: PaymentStatusValue };
};

export function buildOrderEmailView(row: OrderEmailRow, { baseUrl }: { baseUrl: string }): OrderEmailView {
  const locale = orderEmailLocale(row.locale, row.user.locale);
  const base = baseUrl.replace(/\/+$/, "");
  const slot =
    row.deliverySlot !== null && row.slotStartMinute !== null && row.slotEndMinute !== null
      ? { key: row.deliverySlot, startMinute: row.slotStartMinute, endMinute: row.slotEndMinute }
      : null;
  return {
    locale,
    to: row.user.email,
    customerName: row.user.name,
    orderId: row.id,
    orderNumber: row.orderNumber,
    orderUrl: `${base}/${locale}/orders/${row.orderNumber}`,
    placedAt: row.placedAt,
    currency: row.currency,
    // The stored amounts, never recomputed for display (constitution VIII).
    subtotalMinor: row.subtotalMinor,
    deliveryFeeMinor: row.deliveryFeeMinor,
    totalMinor: row.totalMinor,
    discount: row.couponCode !== null && row.discountMinor > 0 ? { code: row.couponCode, amountMinor: row.discountMinor } : null,
    // The names copied into the order, never the current catalog (spec Edge Cases).
    items: [...row.items]
      .sort((a, b) => a.position - b.position)
      .map((item) => ({
        name: locale === "ar" ? item.nameAr : item.nameEn,
        quantity: item.quantity,
        unitPriceMinor: item.unitPriceMinor,
        lineMinor: item.unitPriceMinor * item.quantity,
      })),
    recipient: { name: row.recipientName, phone: row.recipientPhone, isBuyer: row.recipientIsBuyer },
    address: { street: row.addressStreet, area: row.addressArea, city: row.addressCity, notes: row.addressNotes },
    deliveryDate: utcDateToIsoDate(row.deliveryDate),
    slot,
    giftMessage: row.giftMessage,
    payment: { method: row.paymentMethod, status: row.paymentStatus },
  };
}
