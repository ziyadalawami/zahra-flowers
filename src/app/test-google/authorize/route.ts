import { z } from "zod";
import { GOOGLE_CALLBACK_PATH, signFakeGoogleCode } from "@/lib/auth/fake-google";
import { escapeHtml } from "@/lib/email/render";
import { env, GOOGLE_LOGIN_MODE } from "@/lib/env";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * The stand-in for Google's sign-in page (specs/021-google-login research R13,
 * contracts/routes.md). It exists only with `GOOGLE_LOGIN=fake`, which `env.ts` refuses in
 * production; otherwise it is a 404. A tester (or Playwright) picks the Google identity and
 * approves or cancels; the answer goes to the real callback, exactly as Google would send it.
 *
 * Like Google's own screens, it is not part of the store, so its text is not translated (plan.md
 * Complexity Tracking).
 */

const authorizeQuerySchema = z.object({
  redirect_uri: z.string().max(2048),
  state: z.string().min(1).max(2048),
});

const decisionSchema = z.object({
  decision: z.literal("approve"),
  sub: z.string().trim().min(1).max(255),
  email: z.string().trim().min(1).max(320),
  name: z.string().max(500).default(""),
  email_verified: z.literal("on").optional(),
});

const NO_STORE = { "cache-control": "no-store", "x-robots-tag": "noindex" };

export async function GET(request: Request): Promise<Response> {
  if (GOOGLE_LOGIN_MODE !== "fake") return new Response(null, { status: 404 });

  const params = Object.fromEntries(new URL(request.url).searchParams);
  const query = authorizeQuerySchema.safeParse(params);
  if (!query.success || query.data.redirect_uri !== `${env.BETTER_AUTH_URL}${GOOGLE_CALLBACK_PATH}`) {
    return new Response("Bad request", { status: 400, headers: NO_STORE });
  }
  const { redirect_uri: redirectUri, state } = query.data;

  if (params.decision === undefined) return page(redirectUri, state);

  const target = new URL(redirectUri);
  target.searchParams.set("state", state);
  if (params.decision === "cancel") {
    target.searchParams.set("error", "access_denied");
  } else {
    const answer = decisionSchema.safeParse(params);
    if (!answer.success) return new Response("Bad request", { status: 400, headers: NO_STORE });
    const code = signFakeGoogleCode(
      {
        sub: answer.data.sub,
        email: answer.data.email,
        name: answer.data.name,
        emailVerified: answer.data.email_verified === "on",
      },
      env.BETTER_AUTH_SECRET,
    );
    target.searchParams.set("code", code);
  }
  return new Response(null, { status: 302, headers: { ...NO_STORE, location: target.toString() } });
}

function page(redirectUri: string, state: string): Response {
  const hidden = (name: string, value: string) =>
    `<input type="hidden" name="${name}" value="${escapeHtml(value)}">`;
  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>Fake Google sign-in</title>
<style>body{font-family:system-ui,sans-serif;max-width:28rem;margin:2rem auto;padding:0 1rem}label{display:block;margin:.75rem 0}input[type=text],input[type=email]{width:100%;padding:.4rem;box-sizing:border-box}button{margin-inline-end:.5rem;padding:.5rem 1rem}</style>
</head>
<body>
<h1>Fake Google sign-in</h1>
<p>Test stand-in for Google (GOOGLE_LOGIN=fake). Choose the Google account to return.</p>
<form method="get" action="">
${hidden("redirect_uri", redirectUri)}
${hidden("state", state)}
<label>Google account id (sub) <input type="text" name="sub" required value="fake-${Date.now()}"></label>
<label>Email <input type="email" name="email" required></label>
<label>Name <input type="text" name="name"></label>
<label><input type="checkbox" name="email_verified" checked> Email verified by Google</label>
<button type="submit" name="decision" value="approve">Approve</button>
<button type="submit" name="decision" value="cancel" formnovalidate>Cancel</button>
</form>
</body>
</html>`;
  return new Response(html, { status: 200, headers: { ...NO_STORE, "content-type": "text/html; charset=utf-8" } });
}
