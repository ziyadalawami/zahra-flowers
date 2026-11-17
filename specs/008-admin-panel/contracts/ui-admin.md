# Contract: Admin UI, Components and Messages

**Feature**: `008-admin-panel` | **Routes**: [routes.md](./routes.md)

## Components (`src/components/admin/`)

Server Components unless marked **client**.

| Component | Notes |
|-----------|-------|
| `admin-nav.tsx` | `<nav aria-label={t("admin.nav.label")}>` with Orders, Products, Categories and Occasions. Marks the current item with `aria-current="page"` and scrolls sideways on phones. **client** only for `usePathname`. |
| `admin-page-header.tsx` | Heading, optional description and actions slot (for example "Add product") |
| `admin-notice.tsx` | Success and error `Alert` from `?saved=1` / `?deleted=1` or the action state, with `role="status"` or `role="alert"` |
| `order-list-filters.tsx` | GET form: status radio group (All, Pending, Delivered, Cancelled) plus the order-number field and a Search button. Works without JS. |
| `admin-order-table.tsx` | Table on `md+`, cards on phones. Order number (`dir="ltr"`, `XXXX-XXXX`), placed date, delivery date, recipient, `Price`, `OrderStatusBadge` (from 007) |
| `pagination-links.tsx` | Previous/Next links that keep the query, with "Page X of Y" |
| `admin-order-detail.tsx` | Reuses 007's order line and summary pieces. Adds the customer's name and email, and the status history list. |
| `order-status-form.tsx` | **client**. `useActionState(changeOrderStatusAction)`. Native radio group of the other statuses, "Change status" button, then the confirm panel (R11). Focus moves to the confirm heading, and to the result message afterwards. |
| `admin-product-table.tsx` | Main photo (`next/image`, 4:5 thumbnail), name, category, `Price`, featured mark and an Edit link. Search and category filter form above it (GET). |
| `product-form.tsx` | **client**. `useActionState(saveProductAction)`. Sections: Names and description · Web address · Price and category · Occasions and colors · Flower info · Photos. English and Arabic fields come in labelled pairs, side by side on `md+`. Each field has `lang`/`dir` set by the language of its data. Field errors use `aria-describedby`, and focus goes to the first invalid field. The Save button shows a pending state. Fields: `version`, `productId`, `locale`. |
| `slug-field.tsx` | **client**. Suggests `slugify(nameEn)` while the field is untouched. Shows a warning when the value differs from the saved slug; without JS, the hint is always shown. |
| `care-tips-fields.tsx` | Six numbered pairs (English/Arabic) without JS. With JS, starts with the filled pairs plus one empty pair and has an "Add tip" button. |
| `photo-manager.tsx` | **client**. A list of photo cards, each with a 4:5 preview, "Main photo" / "Hover photo" labels for positions 1 and 2, `altEn`/`altAr` inputs, Move up/Move down buttons (`aria-label` with the photo number) and Remove. "Add photos" accepts several files: each is checked and shrunk in the browser (R6) and uploaded through `uploadProductPhotoAction` one at a time, with a per-photo progress and error line. A `<noscript>` block provides a file input, the "Upload photo" button (`intent=upload`), number fields for order, Remove checkboxes and the 4 MB hint. Shows the photo reminder (US4-3): flowers, plants or still life only, never people, in the shop's consistent style, bouquets photographed from above. |
| `delete-product-form.tsx` | **client**. Two-step confirm (R11), with a destructive `Button`. |
| `catalog-text-form.tsx` | **client**. A category or occasion form with names (and descriptions for occasions), and a slug shown read-only. |
| `admin-catalog-list.tsx` | Categories and occasions with product counts. The occasion illustration comes from `src/components/decor/occasions/`, decorative with `aria-hidden`. |

Changed components:
- `layout/account-menu.tsx` and `layout/header-account.tsx`: add the "Admin panel" item when
  `isAdmin` is true.
- `auth/login-form.tsx`: the `admin` and `adminReauth` reason notes.

## Message keys (both `messages/en.json` and `messages/ar.json`)

The keys are camelCase and grouped by namespace. Every key exists in both files
(`messages-parity.test.ts`).

```text
accountMenu.admin
auth.login.reasons.admin, auth.login.reasons.adminReauth
admin.meta.title, admin.nav.{label, home, orders, products, categories, occasions}
admin.home.{title, intro}
admin.common.{save, saving, saved, cancel, confirm, edit, back, required, englishLabel,
              arabicLabel, forbidden, genericError, notFound}
admin.orders.{title, empty, emptyFiltered, columns.*, status.{all, PENDING, DELIVERED, CANCELLED},
              search.{label, hint, submit, invalid}, page, previous, next,
              detail.{customer, customerEmail, history, historyEmpty, historyEntry, changedBy},
              statusForm.{legend, submit, confirmTitle, confirmBody, success, stale, unchanged}}
admin.products.{title, add, empty, emptyFiltered, search.*, filterCategory, columns.*,
                featuredYes, featuredNo, saved, created, deleted, stale, gone,
                form.{sections.*, fields.*, hints.*, slugChangeWarning, slugNoScriptHint},
                delete.{title, warning, submit, confirmTitle, confirmBody}}
admin.photos.{title, add, uploading, uploaded, main, hover, moveUp, moveDown, remove, altEn,
              altAr, position, reminder, noScriptSizeHint, countHint,
              errors.{photoType, photoTooLarge, photoTooSmall, photoUnreadable, tooManyPending,
                      uploadFailed}}
admin.categories.{title, productCount, editTitle, slugReadOnly, saved}
admin.occasions.{title, productCount, editTitle, slugReadOnly, saved}
admin.errors.{required, tooLong, slugFormat, slugTaken, slugFromName, priceFormat,
              priceTooManyDecimals, priceZero, priceTooLarge, categoryRequired,
              colorsRequired, careTipsRequired, careTipsCount, careTipsTooMany,
              lifespanFormat, lifespanRange, lifespanOrder, photoCount, photoAltRequired,
              photoUnavailable, religiousOccasion}
```

Messages that name limits (sizes, counts, characters) take ICU arguments, so numbers are formatted
for the locale. Photo error messages state the accepted types and sizes (US4-6), for example
"Use a JPEG, PNG or WebP photo of at most {maxMb} MB and at least {minWidth} × {minHeight}
pixels."

## Accessibility and layout checks (FR-024–FR-026, SC-007)

- Every admin page passes axe with no serious or critical issues in `/en` and `/ar`
  (`tests/e2e/helpers/axe.ts`).
- Keyboard-only paths:
  - find an order, change its status and confirm;
  - edit a product and save;
  - upload, reorder and remove photos with the buttons;
  - delete a product with the confirmation.
- Every control has a translated visible label or `aria-label`. Move buttons name the photo
  ("Move photo 2 up").
- Results are announced: success and stale messages use `role="status"`, errors `role="alert"`.
- Phones (360 px): no horizontal page scroll. Only the admin nav row and wide tables scroll inside
  their own containers.
- RTL: only logical utilities, and directional icons (pagination chevrons, move arrows) use
  `rtl:-scale-x-100` where needed. Order numbers, slugs, prices typed in and emails are
  `dir="ltr"`.
- Pending states: every submit button uses `useFormStatus`. Links into admin pages show
  `PendingLinkIndicator`.
