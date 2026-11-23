import "server-only";
import { prisma } from "@/lib/db";
import type { OrderEmailRow } from "./order-email-view";

/**
 * One read of everything an order email shows (specs/014-order-emails research R10): the order's
 * copied amounts, recipient, address and delivery, its items in cart order, and the customer's
 * account email, name and sign-up language. Null when the order no longer exists.
 */
export async function readOrderForEmail(orderId: string): Promise<OrderEmailRow | null> {
  return prisma.order.findUnique({
    where: { id: orderId },
    select: {
      id: true,
      orderNumber: true,
      locale: true,
      currency: true,
      subtotalMinor: true,
      deliveryFeeMinor: true,
      // specs/018-discount-coupons FR-016.
      discountMinor: true,
      couponCode: true,
      totalMinor: true,
      recipientName: true,
      recipientPhone: true,
      recipientIsBuyer: true,
      paymentMethod: true,
      paymentStatus: true,
      addressStreet: true,
      addressArea: true,
      addressCity: true,
      addressNotes: true,
      deliveryDate: true,
      deliverySlot: true,
      slotStartMinute: true,
      slotEndMinute: true,
      giftMessage: true,
      placedAt: true,
      items: {
        orderBy: { position: "asc" },
        select: { nameEn: true, nameAr: true, unitPriceMinor: true, quantity: true, position: true },
      },
      user: { select: { email: true, name: true, locale: true } },
    },
  });
}
