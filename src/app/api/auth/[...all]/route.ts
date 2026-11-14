import { toNextJsHandler } from "better-auth/next-js";
import { auth } from "@/lib/auth/auth";
import { toPublicSession } from "@/lib/auth/public-session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const handler = toNextJsHandler(auth);

const GET_SESSION_PATH = "/api/auth/get-session";
const SIGN_OUT_PATH = "/api/auth/sign-out";

function notFound(): Response {
  return new Response(null, { status: 404 });
}

function pathOf(request: Request): string {
  return new URL(request.url).pathname.replace(/\/+$/, "");
}

/**
 * The public auth surface is an allowlist (research R2, contracts/routes.md): sign-up, sign-in,
 * reset and verification are reachable only through our Server Actions, which validate and
 * throttle. The session body is rebuilt so the session token never reaches JavaScript.
 */
export async function GET(request: Request): Promise<Response> {
  if (pathOf(request) !== GET_SESSION_PATH) return notFound();

  const response = await handler.GET(request);
  const headers = new Headers(response.headers);
  headers.delete("content-length");
  headers.set("cache-control", "no-store");
  if (!response.ok) {
    return new Response(null, { status: response.status, headers });
  }
  const body: unknown = await response.json();
  return Response.json(toPublicSession(body), { status: response.status, headers });
}

export async function POST(request: Request): Promise<Response> {
  if (pathOf(request) !== SIGN_OUT_PATH) return notFound();
  return handler.POST(request);
}
