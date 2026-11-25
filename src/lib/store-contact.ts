/**
 * The studio's contact details, in one place (Contact page, redesign 2026-11-25).
 *
 * FICTIONAL: this is a demo store, so every detail is made up and can't reach anyone. The email
 * is on the reserved `.example` domain and the phone number uses the invalid country code +000.
 * The studio's district is text in both languages, under `contact.districtValue` in the
 * messages. Replace them here (and there) if the store ever becomes real.
 */
export const STORE_CONTACT = {
  email: "hello@zahra.example",
  /** Shown as written; `tel:` gets the same digits without spaces. */
  phone: "+000 555 0100",
  /** Studio hours, in minutes after midnight, store time (STORE_TIME_ZONE). */
  hours: { openMinute: 9 * 60, closeMinute: 19 * 60 },
} as const;
