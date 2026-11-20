import { randomBytes } from "node:crypto";
import type { Page } from "@playwright/test";
import { expect, sql } from "./users";

// Helpers for specs/009-user-profile: saved addresses and the profile phone.

export type AddressInput = {
  label: string;
  recipientName: string;
  recipientPhone: string;
  addressStreet: string;
  addressArea: string;
  addressCity: string;
  addressNotes: string;
};

export const SAMPLE_ADDRESS: AddressInput = {
  label: "Home",
  recipientName: "Sara Ahmed",
  recipientPhone: "0501234567",
  addressStreet: "12 Rose Street, Building 4",
  addressArea: "Al Olaya",
  addressCity: "Riyadh",
  addressNotes: "",
};

const LABELS: Record<keyof AddressInput, string> = {
  label: "Label (optional)",
  recipientName: "Recipient's name",
  recipientPhone: "Recipient's phone",
  addressStreet: "Street and building",
  addressArea: "Area or district",
  addressCity: "City",
  addressNotes: "Delivery notes (optional)",
};

/** Fills the English saved-address form; only the given fields are changed. */
export async function fillAddressForm(page: Page, values: Partial<AddressInput>): Promise<void> {
  for (const [key, value] of Object.entries(values) as [keyof AddressInput, string][]) {
    await page.getByLabel(LABELS[key], { exact: true }).fill(value);
  }
}

/** Adds an address through `/en/account/addresses/new` and waits for the account page. */
export async function addAddressViaUi(page: Page, overrides: Partial<AddressInput> = {}): Promise<AddressInput> {
  const address = { ...SAMPLE_ADDRESS, ...overrides };
  await page.goto("/en/account/addresses/new");
  await fillAddressForm(page, address);
  await page.getByRole("button", { name: "Save address" }).click();
  await expect(page).toHaveURL(/\/en\/account\?notice=addressAdded/);
  return address;
}

async function userId(email: string): Promise<string> {
  const [row] = await sql<{ id: string }>("select id from users where email = $1", [email]);
  return row.id;
}

/** Inserts `count` addresses straight into the database (for the limit), the first one default. */
export async function insertAddresses(email: string, count: number): Promise<string[]> {
  const owner = await userId(email);
  const [{ n }] = await sql<{ n: string }>("select count(*)::text as n from saved_addresses where user_id = $1", [owner]);
  const ids: string[] = [];
  for (let index = 0; index < count; index += 1) {
    const id = `ce2e${randomBytes(10).toString("hex")}`;
    await sql(
      `insert into saved_addresses
         (id, user_id, label, recipient_name, recipient_phone, address_street, address_area, address_city,
          is_default, created_at, updated_at)
       values ($1, $2, $3, 'Test Recipient', '0500000000', 'Test Street', 'Test Area', 'Test City', $4,
               now() - ($5 || ' minutes')::interval, now())`,
      [id, owner, `Test ${index + 1}`, Number(n) === 0 && index === 0, String(count - index)],
    );
    ids.push(id);
  }
  return ids;
}

export type AddressRow = {
  id: string;
  label: string | null;
  recipient_name: string;
  recipient_phone: string;
  address_street: string;
  is_default: boolean;
};

/** The account's addresses, newest first. */
export async function listAddresses(email: string): Promise<AddressRow[]> {
  return sql<AddressRow>(
    `select a.id, a.label, a.recipient_name, a.recipient_phone, a.address_street, a.is_default
       from saved_addresses a join users u on u.id = a.user_id
      where u.email = $1 order by a.created_at desc, a.id desc`,
    [email],
  );
}

export async function readPhone(email: string): Promise<string | null> {
  const [row] = await sql<{ phone: string | null }>("select phone from users where email = $1", [email]);
  return row.phone;
}

export async function setPhone(email: string, phone: string | null): Promise<void> {
  await sql("update users set phone = $2 where email = $1", [email, phone]);
}
