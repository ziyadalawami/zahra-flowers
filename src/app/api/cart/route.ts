import { readCartSummary, resolveCartOwner } from "@/lib/cart/cart-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE = { "cache-control": "private, no-store" };

/**
 * The header's cart count (specs/006-shopping-cart research R2, contracts/routes.md
 * "GET /api/cart"). Read in the browser so catalog pages stay static. It never writes: no cart
 * is created or deleted and no cookie is set. Other methods get Next's automatic 405.
 */
export async function GET(): Promise<Response> {
  try {
    const summary = await readCartSummary(await resolveCartOwner());
    return Response.json(summary, { headers: NO_STORE });
  } catch (error) {
    console.warn(
      JSON.stringify({ scope: "cart", event: "summary failure", reason: error instanceof Error ? error.name : "unknown" }),
    );
    return Response.json({ error: "unexpected" }, { status: 500, headers: NO_STORE });
  }
}
