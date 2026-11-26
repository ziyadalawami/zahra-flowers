-- Login with Google (specs/021-google-login data-model.md).

-- AlterEnum
ALTER TYPE "AuthThrottleKind" ADD VALUE 'GOOGLE_LOGIN_REQUEST';

-- CreateIndex
-- One Google account belongs to at most one store user (FR-013).
CREATE UNIQUE INDEX "accounts_provider_id_account_id_key" ON "accounts"("provider_id", "account_id");

-- Added by hand: a store user has at most one Google account, even if two logins race (FR-013).
-- The account.create.before hook gives the friendly error; this index is the guarantee.
CREATE UNIQUE INDEX "accounts_one_google_per_user" ON "accounts"("user_id") WHERE "provider_id" = 'google';
