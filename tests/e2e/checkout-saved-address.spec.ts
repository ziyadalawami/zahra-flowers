import { addAddressViaUi, insertAddresses, listAddresses, SAMPLE_ADDRESS, setPhone } from "./helpers/account";
import { expectNoSeriousA11yIssues } from "./helpers/axe";
import {
  chooseSlot,
  comfortableDate,
  customerWithCart,
  field,
  fillCheckoutDetails,
  placeOrder,
  setDeliveryDate,
  waitForHydration,
} from "./helpers/checkout";
import { expect, logIn, signUpAndVerify, sql, test } from "./helpers/users";

// specs/009-user-profile US3: saved addresses at checkout (FR-008, FR-014–FR-019, SC-006).

test.describe.configure({ timeout: 150_000 });

const OFFICE = {
  label: "Office",
  recipientName: "Omar Saleh",
  recipientPhone: "0551112222",
  addressStreet: "1 Office Park, Tower B",
  addressArea: "King Fahd District",
  addressCity: "Riyadh",
  addressNotes: "Reception, 3rd floor",
};

function picker(page: Parameters<typeof signUpAndVerify>[0]) {
  return page.locator('[data-slot="saved-address-picker"]');
}

async function submitDetails(page: Parameters<typeof signUpAndVerify>[0]) {
  await page.locator('[data-slot="checkout-details"] button[type="submit"]').click();
  await expect(page).toHaveURL(/\/en\/checkout\/review/);
}

async function orderRow(orderNumber: string) {
  const [row] = await sql<{ recipient_name: string; recipient_phone: string; address_street: string }>(
    "select recipient_name, recipient_phone, address_street from orders where order_number = $1",
    [orderNumber],
  );
  return row;
}

test("the default address is pre-selected; switching fills only recipient and address", async ({ page }) => {
  await customerWithCart(page, [["sunset-tulips", 1]]);
  await addAddressViaUi(page, { ...SAMPLE_ADDRESS, label: "Home" });
  await addAddressViaUi(page, OFFICE);

  await page.goto("/en/checkout");
  await waitForHydration(page);
  await expect(picker(page).getByRole("radio", { name: /Home/ })).toBeChecked();
  await expect(field(page, "recipientName")).toHaveValue(SAMPLE_ADDRESS.recipientName);
  await expect(field(page, "addressStreet")).toHaveValue(SAMPLE_ADDRESS.addressStreet);
  // A saved address can't be saved again.
  await expect(page.getByLabel("Save to my addresses")).toBeHidden();

  await setDeliveryDate(page, comfortableDate());
  await chooseSlot(page, "afternoon");
  await field(page, "giftMessage").fill("For the team");
  await picker(page).getByRole("radio", { name: /Office/ }).check();
  await expect(field(page, "recipientName")).toHaveValue(OFFICE.recipientName);
  await expect(field(page, "recipientPhone")).toHaveValue(OFFICE.recipientPhone);
  await expect(field(page, "addressNotes")).toHaveValue(OFFICE.addressNotes);
  await expect(field(page, "giftMessage")).toHaveValue("For the team");

  // "A new address" clears recipient and address, keeps the rest, and offers saving.
  await picker(page).getByRole("radio", { name: "A new address" }).check();
  await expect(field(page, "recipientName")).toHaveValue("");
  await expect(field(page, "addressStreet")).toHaveValue("");
  await expect(field(page, "giftMessage")).toHaveValue("For the team");
  await expect(page.getByLabel("Save to my addresses")).toBeVisible();
  await expect(page.getByLabel("Save to my addresses")).not.toBeChecked();

  await expectNoSeriousA11yIssues(page);
});

test("edits apply to this order only, and later address changes never touch the order", async ({ page }) => {
  const account = await customerWithCart(page, [["sunset-tulips", 1]]);
  await addAddressViaUi(page, { ...SAMPLE_ADDRESS, label: "Home" });

  await page.goto("/en/checkout");
  await waitForHydration(page);
  await field(page, "addressNotes").fill("Ring twice");
  await setDeliveryDate(page, comfortableDate());
  await chooseSlot(page, "afternoon");
  await submitDetails(page);
  const orderNumber = await placeOrder(page);

  let [saved] = await listAddresses(account.email);
  expect(saved.address_street).toBe(SAMPLE_ADDRESS.addressStreet);
  const [notes] = await sql<{ address_notes: string | null }>("select address_notes from saved_addresses where id = $1", [saved.id]);
  expect(notes.address_notes).toBeNull();

  // Edit, then delete the saved address: the order keeps what it was placed with (SC-006).
  await page.goto(`/en/account/addresses/${saved.id}`);
  await page.getByLabel("Street and building").fill("99 Changed Street");
  await page.getByRole("button", { name: "Save address" }).click();
  await expect(page).toHaveURL(/notice=addressUpdated/);
  [saved] = await listAddresses(account.email);
  expect(saved.address_street).toBe("99 Changed Street");
  await page.getByRole("button", { name: "Delete Home" }).click();
  await page.locator('[data-slot="delete-confirm"]').getByRole("button", { name: "Delete" }).click();
  await expect(page).toHaveURL(/notice=addressDeleted/);

  expect(await orderRow(orderNumber)).toEqual({
    recipient_name: SAMPLE_ADDRESS.recipientName,
    recipient_phone: SAMPLE_ADDRESS.recipientPhone,
    address_street: SAMPLE_ADDRESS.addressStreet,
  });
  await page.goto(`/en/orders/${orderNumber}`);
  await expect(page.getByRole("main")).toContainText(SAMPLE_ADDRESS.addressStreet);
});

test("a new address can be saved from checkout, and the summary says what happened", async ({ page }) => {
  const account = await customerWithCart(page, [["sunset-tulips", 1]]);

  // No saved addresses: no picker, the save box is offered (US3-6).
  await page.goto("/en/checkout");
  await expect(picker(page)).toHaveCount(0);
  await fillCheckoutDetails(page, { recipientName: "Nora Ali", recipientPhone: "0503334444" });
  await page.getByLabel("Save to my addresses").check();
  await submitDetails(page);
  await expect(page).toHaveURL(/address=saved/);
  await expect(page.locator('[data-slot="checkout-address-notice"]')).toHaveText("The address was saved to your account.");

  const rows = await listAddresses(account.email);
  expect(rows).toHaveLength(1);
  expect(rows[0]).toMatchObject({ recipient_name: "Nora Ali", recipient_phone: "0503334444", is_default: true });

  // "Edit details" keeps what was entered and now matches the saved address (FR-018).
  await page.goto("/en/checkout");
  await waitForHydration(page);
  await expect(field(page, "recipientName")).toHaveValue("Nora Ali");
  await expect(picker(page).getByRole("radio", { name: /Nora Ali/ })).toBeChecked();
});

test("at 10 addresses the new address isn't saved but checkout continues", async ({ page }) => {
  const account = await customerWithCart(page, [["sunset-tulips", 1]]);
  await insertAddresses(account.email, 10);

  await page.goto("/en/checkout");
  await waitForHydration(page);
  await picker(page).getByRole("radio", { name: "A new address" }).check();
  await fillCheckoutDetails(page, { recipientName: "Eleventh Person" });
  await page.getByLabel("Save to my addresses").check();
  await submitDetails(page);
  await expect(page).toHaveURL(/address=notSaved/);
  await expect(page.locator('[data-slot="checkout-address-notice"]')).toContainText("you already have 10 saved addresses");
  await expect(page.getByRole("main")).toContainText("Eleventh Person");
  expect(await listAddresses(account.email)).toHaveLength(10);
});

test("I'm the recipient fills the name and the profile phone", async ({ page }) => {
  const account = await customerWithCart(page, [["sunset-tulips", 1]]);
  await setPhone(account.email, "0507778888");

  await page.goto("/en/checkout");
  await waitForHydration(page);
  await page.getByLabel("I'm the recipient").check();
  await expect(field(page, "recipientName")).toHaveValue(account.name);
  await expect(field(page, "recipientPhone")).toHaveValue("0507778888");
});

test("another customer's address id in the URL is ignored", async ({ page, browser }) => {
  const owner = await signUpAndVerify(page);
  await logIn(page, { email: owner.email });
  const [foreignId] = await insertAddresses(owner.email, 1);

  const context = await browser.newContext({ extraHTTPHeaders: { "X-Forwarded-For": "10.8.8.8" } });
  const other = await context.newPage();
  await customerWithCart(other, [["sunset-tulips", 1]]);
  await other.goto(`/en/checkout?address=${foreignId}`);
  await expect(field(other, "recipientName")).toHaveValue("");
  await expect(other.getByRole("main")).not.toContainText("Test Recipient");
  await context.close();
});
