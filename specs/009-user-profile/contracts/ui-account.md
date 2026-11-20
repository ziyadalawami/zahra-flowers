# Contract: Account UI, Checkout Picker and Messages

**Feature**: `009-user-profile` | [routes.md](./routes.md) | [research.md](../research.md)

General rules for every component below:
- Built from `src/components/ui/` (`Button`, `Input`, `Textarea`, `Label`, `Card`, `Alert`) and
  theme tokens. Native radios and checkboxes are styled with `accent-primary`, as in checkout (see
  plan Complexity Tracking).
- Logical utilities only (`ms-`, `pe-`, `text-start`, …). Phones, which are digits, render with
  `dir="ltr"`; names, labels and address text render with `dir="auto"` so Arabic and Latin each
  read in their own direction (spec Edge Cases "Language").
- Every submit shows a pending state (`useFormStatus`); errors are translated, sit next to their
  field with `aria-describedby`, and focus moves to the first invalid field or the form alert.
- Forms take the Server Action straight into `useActionState`, send `locale` as a hidden field and
  remount with `key={state.nonce}` (R5).

## Components

### Account (`src/components/account/`)

| Component | Kind | Contents |
|-----------|------|----------|
| `AccountSection` | server | Heading + description + children, `aria-labelledby`, anchor id. |
| `ProfileForm` | client | Name (`autoComplete="name"`), email as read-only text (`dir="ltr"`, not an input), phone (`type="tel"`, `inputMode="tel"`, hint as in checkout, optional). Success: inline `role="status"` message and `refetch()` of the session (R2). |
| `SavedAddressList` | server | Empty state (`account.addresses.empty`) or a list (`<ul>`), sorted by R3. Each item: `SavedAddressCard`. |
| `SavedAddressCard` | server | Label (or recipient name when no label) as heading, "Default" badge, recipient name, phone, street, area, city, notes; actions: "Edit" link, `SetDefaultForm` (hidden on the default), `DeleteAddressForm`. |
| `SetDefaultForm` | client | One button "Set as default", with the address label in its accessible name. |
| `DeleteAddressForm` | client | Step 1: "Delete" button (`intent=review`). Step 2 (`state.status === "confirm"`): the question with the address's label/recipient, "Delete" (`intent=confirm`, destructive) and "Keep" (resets the form). Focus moves to the question. |
| `SavedAddressForm` | client | `label` (hint: e.g. "Home", "Mum"), recipient name, phone, street, area, city, notes, using checkout's `TextField`/`TextAreaField` pieces (moved to a shared `address-fields.tsx`). Submit "Save address"; "Cancel" link back to `/account#addresses`. |
| `AddressLimitNotice` | server | Shown instead of "Add address" (and on `/account/addresses/new`) at 10 addresses. |
| `AccountNotice` | server | `role="status"` alert for `?notice=`. |
| `ChangePasswordForm` | client | Two `PasswordField`s (`current-password`, `new-password`), password rules hint (002), a "Forgot your password?" link, submit "Change password". Never pre-fills passwords. Throttle: `Cooldown` text from `retryAfterSeconds`. Success: `role="status"` message saying other devices were logged out; `refetch()`. |

### Checkout (`src/components/checkout/`, changed)

| Component | Change |
|-----------|--------|
| `SavedAddressPicker` | **New**, client. `<form method="get" action="/{locale}/checkout">` with a `<fieldset>` + legend "Deliver to", one native radio per saved address (label + recipient + short address, "Default" badge) and "A new address". A "Use this address" submit button is rendered for no-JS and hidden once hydrated (`use-hydrated`). With JavaScript, `onChange` fills or clears the details form's recipient/address inputs and the hidden `addressSource`, and shows/hides "Save to my addresses" (R6). |
| `CheckoutDetailsForm` | + hidden `addressSource`; + "Save to my addresses" checkbox (unticked, shown only for `new`); + `accountPhone` prop: "I'm the recipient" also fills an empty phone (R7). |
| `CheckoutAddressNotice` | **New**, server, on `/checkout/review`: `saved` (status), `notSaved` (limit, with a link to `/account#addresses`), `saveFailed`. |

### Layout (changed)

- `AccountMenu` and the mobile `AccountPanel`: "My account" (`/account`) as the **first** item,
  before "My orders", with `PendingLinkIndicator`.

## Message keys (both `en.json` and `ar.json`)

```text
accountMenu.account                       "My account"
auth.login.reasons.account                "Please log in to see your account."

account.title / account.description
account.details.{heading, description, name, email, emailHint, phone, phoneHint, submit,
                 submitting, saved}
account.addresses.{heading, description, empty, add, limitReached ({max}), default, setDefault,
                   setDefaultLabel ({name}), edit, editLabel ({name}), delete, deleteLabel ({name}),
                   deleteQuestion ({name}), deleteConfirm, deleteKeep, deleting}
account.addressForm.{addTitle, editTitle, label, labelHint, submit, submitting, cancel, back}
account.notices.{addressAdded, addressUpdated, addressDeleted, addressDeletedNewDefault ({name}),
                 missing, limit}
account.password.{heading, description, current, new, rules, forgotLink, submit, submitting,
                  changed}
account.errors.{unexpected, passwordUnchanged, currentPasswordWrong, tooManyAttempts ({minutes})}

checkout.savedAddresses.{legend, newAddress, useThis, default}
checkout.saveAddress                      "Save to my addresses"
checkout.addressNotice.{saved, notSaved ({max}), saveFailed, manageLink}

emails.passwordChanged.when               "This happened on {time}."
```

Address field labels and their errors reuse `checkout.recipient.*`, `checkout.address.*` and
`checkout.errors.*`; name errors reuse `auth.errors.name*`; password rules and errors reuse
`auth.fields.*` and `auth.errors.password*`. All text passes `messages-parity.test.ts` and the
religious-occasion content check.

## Accessibility checks (e2e, axe, both locales)

- `/account` (empty and with addresses, during a delete confirmation), `/account/addresses/new`,
  an edit page, and `/checkout` with the picker: no serious or critical axe violations.
- Keyboard only: open "My account" from the account menu, save details, add an address, set
  default, delete with confirmation, change the password; choose a saved address at checkout with
  arrow keys in the radio group.
- Screen reader names: each address's buttons include its label or recipient name
  (`setDefaultLabel`, `editLabel`, `deleteLabel`), so a list of "Edit" buttons is distinguishable.
