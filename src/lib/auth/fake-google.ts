import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";

/**
 * The stand-in for Google used with `GOOGLE_LOGIN=fake` (specs/021-google-login research R13).
 *
 * Better Auth's generic OAuth plugin registers it under the id `google`, in front of the built-in
 * provider, so it uses the same `/api/auth/callback/google` route, state checks, account linking
 * and hooks as the real Google. Only two steps differ: the authorization page is our own
 * `/test-google/authorize`, and the "code" it returns is the chosen identity, signed, which
 * `getToken` checks instead of calling Google.
 *
 * Pure apart from `node:crypto`: the secret is passed in, so unit tests need no environment.
 */

export const fakeGoogleIdentitySchema = z.object({
  sub: z.string().trim().min(1).max(255),
  email: z.string().trim().min(1).max(320),
  name: z.string().max(500),
  emailVerified: z.boolean(),
});
export type FakeGoogleIdentity = z.infer<typeof fakeGoogleIdentitySchema>;

/** A key used only for fake codes, so a code is never valid for anything else. */
function codeKey(secret: string): Buffer {
  return createHmac("sha256", secret).update("fake-google-code").digest();
}

function signature(payload: string, secret: string): string {
  return createHmac("sha256", codeKey(secret)).update(payload).digest("base64url");
}

/** `base64url(JSON identity).base64url(HMAC)`. */
export function signFakeGoogleCode(identity: FakeGoogleIdentity, secret: string): string {
  const payload = Buffer.from(JSON.stringify(identity), "utf8").toString("base64url");
  return `${payload}.${signature(payload, secret)}`;
}

/** The identity in a code, or `null` for anything forged, tampered with or malformed. */
export function readFakeGoogleCode(code: string, secret: string): FakeGoogleIdentity | null {
  const parts = code.split(".");
  if (parts.length !== 2) return null;
  const [payload, given] = parts;
  const expected = Buffer.from(signature(payload, secret));
  const actual = Buffer.from(given);
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return null;
  try {
    const parsed = fakeGoogleIdentitySchema.safeParse(JSON.parse(Buffer.from(payload, "base64url").toString("utf8")));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

/** The callback path of the provider id `google`, the same for the real and the fake Google. */
export const GOOGLE_CALLBACK_PATH = "/api/auth/callback/google";
export const FAKE_GOOGLE_AUTHORIZE_PATH = "/test-google/authorize";

type ProfileMapper = (profile: { name?: unknown; email?: unknown }) => Promise<Record<string, unknown>>;

/**
 * The `genericOAuth` provider entry for the fake. The "access token" is the signed code itself;
 * `getUserInfo` reads the identity back out of it. `mapProfileToUser` is the real provider's own
 * mapper, so both build accounts the same way.
 */
export function fakeGoogleOAuthConfig(baseUrl: string, secret: string, mapProfileToUser: ProfileMapper) {
  return {
    providerId: "google",
    name: "Google",
    clientId: "fake-google",
    clientSecret: "fake-google",
    authorizationUrl: `${baseUrl}${FAKE_GOOGLE_AUTHORIZE_PATH}`,
    scopes: ["openid", "email", "profile"],
    pkce: true,
    async getToken({ code }: { code: string }) {
      if (!readFakeGoogleCode(code, secret)) throw new Error("Invalid fake Google code");
      return { accessToken: code, tokenType: "Bearer" };
    },
    async getUserInfo(tokens: { accessToken?: string }) {
      const identity = tokens.accessToken ? readFakeGoogleCode(tokens.accessToken, secret) : null;
      if (!identity) return null;
      return {
        id: identity.sub,
        sub: identity.sub,
        email: identity.email,
        name: identity.name,
        emailVerified: identity.emailVerified,
      };
    },
    mapProfileToUser,
  };
}
