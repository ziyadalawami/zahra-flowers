import { createAuthClient } from "better-auth/react";

/**
 * Browser client (research R3). Only `useSession` (GET /api/auth/get-session) and `signOut`
 * (POST /api/auth/sign-out) are used; every other auth call goes through a Server Action.
 */
export const authClient = createAuthClient();

export const { useSession, signOut } = authClient;
