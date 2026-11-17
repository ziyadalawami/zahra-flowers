"use client";

import { useEffect } from "react";
import { useCart } from "@/components/cart/cart-provider";

/**
 * Clears the header cart badge right after an order is placed (specs/007-checkout research R10):
 * the cart was emptied on the server, and the provider would otherwise show the old count until
 * its next refetch.
 */
export function CartCountReset({ placed }: { placed: boolean }) {
  const { setTotalQuantity } = useCart();
  useEffect(() => {
    if (placed) setTotalQuantity(0);
  }, [placed, setTotalQuantity]);
  return null;
}
