# Implementation Plan: Offline Form Handling

**Branch**: `023-offline-forms` | **Date**: 2026-12-09 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `specs/023-offline-forms/spec.md`

## Summary

A form sent while the phone has no connection currently throws the whole page away for the general
error page (reproduced with Add to cart). One `submit` listener on `window` holds every form while the
device reports it is offline, so nothing is sent and the page with every typed value stays; a small
one amber `OfflineSubmitToast` says why and closes when the connection returns (User Story 1;
first built as a message in each form, changed after review). When the connection drops after a form
was sent, the error page recognises a connection failure and says the result couldn't be confirmed,
pointing to My orders (User Story 2); the existing checkout key and payment session rules already make
a repeated Place order or payment safe, and new E2E tests prove it. A slim `OfflineNotice` above the
header shows while offline (User Story 3). No data, no new dependency, no change to no-JS forms.

## Technical Context

**Language/Version**: TypeScript 5 (strict), React 19.3, Node >= 24

**Primary Dependencies**: Next.js 16.4.6 (App Router), next-intl ^4.15.1, Tailwind CSS 4.3.3,
lucide-react 1.73.0 (all existing; nothing added)

**Storage**: N/A (no data; [data-model.md](./data-model.md))

**Testing**: Vitest (pure rules, coverage guard), Playwright Chromium (`setOffline`, `page.route`)

**Target Platform**: modern mobile and desktop browsers; Vercel

**Project Type**: web application (Next.js App Router, single project)

**Performance Goals**: offline message within 2 s of pressing; notice within 2 s of losing or regaining
the connection (SC-002, SC-005). In practice both are immediate: no request is made.

**Constraints**: no-JS forms unchanged; no Server Action wrapped or bound; no timer on requests
(Clarifications Q2); bilingual, RTL, screen reader and keyboard friendly; no personal data in logs

**Scale/Scope**: 39 files with forms (28 `useActionState` action forms, 6 auth forms, 5 GET forms),
one error page, one notice, 5 message keys

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Check | Status |
|-----------|-------|--------|
| I. Bilingual | All 5 new strings in `en.json` and `ar.json` (parity test); message and notice use logical classes; checked in `/ar` | Pass |
| II. Type safety & server validation | No new input reaches the server; pure rules typed, `unknown` narrowed in `isConnectionError` | Pass |
| III. Mobile-first, clear UX | The point of the feature: translated, actionable message instead of a lost page; keyboard and screen reader (hidden `aria-live` regions); no-JS forms keep working | Pass |
| IV. Tested commerce logic | `shouldHoldSubmit` and `isConnectionError` unit-tested; no double order or charge proven by E2E with a dropped answer (SC-004) | Pass |
| V. Build only what is specified | Spec 023; no offline browsing, caching, queuing or installable app | Pass |
| VI. Secure by default | No new endpoint, cookie or secret; logs add only `kind: "connection"` | Pass |
| VII. Garden design | Theme tokens and existing alert styles; on `/style-guide`; motion under the animate skill with reduced-motion fallback | Pass |
| VIII. One currency | Not affected | Pass |

Re-check after Phase 1 design: unchanged, all pass. No Complexity Tracking needed.

## Project Structure

### Documentation (this feature)

```text
specs/023-offline-forms/
├── plan.md              # This file
├── research.md          # Phase 0: R1–R9
├── data-model.md        # Phase 1: browser state and pure rules only
├── quickstart.md        # Phase 1: how to check it
├── contracts/
│   └── ui.md            # Phase 1: guard, message, error page, notice, messages
├── checklists/
│   └── requirements.md
└── tasks.md             # Phase 2 (/speckit-tasks)
```

### Source Code (repository root)

```text
src/
├── app/[locale]/
│   ├── layout.tsx                         # mounts OfflineSubmitGuard and OfflineNotice
│   └── error.tsx                          # connection failure branch (R3)
├── components/connection/                 # new folder
│   ├── offline-submit-guard.tsx           # window capture listener (R2)
│   ├── offline-submit-toast.tsx           # one amber toast for every form (R6, revised)
│   ├── offline-notice.tsx                 # slim notice while offline (R8)
│   └── use-online.ts                      # useSyncExternalStore on navigator.onLine
├── components/ui/toast.tsx                # `warning` variant
├── components/style-guide/                # notice and message samples
├── app/[locale]/style-guide/page.tsx
├── lib/connection/connection-rules.ts     # shouldHoldSubmit, isConnectionError (pure)
└── app/globals.css                        # notice entrance/exit with reduced-motion fallback

messages/en.json, messages/ar.json         # connection.*, errorPage.connection*

tests/
├── unit/connection-rules.test.ts
└── e2e/offline-forms.spec.ts              # US1–US3 (setOffline, dropped answers)
```

**Structure Decision**: single Next.js project, following the existing feature-folder layout: client
pieces in `src/components/connection/`, pure rules in `src/lib/connection/`, tests in `tests/unit` and
`tests/e2e`. The E2E spec places orders and changes nothing in the catalog, so it runs in the normal
`chromium` project.

## Notes for tasks

- First verify R1/R3 against the real error object (type, digest) in Chromium before writing
  `isConnectionError`.
- The admin product form uploads photos: check that chosen files survive a held submit (spec Edge
  Cases).
- Add spec 023 to the table in `CLAUDE.md` and describe the guard under Architecture → Forms.
- Visual pieces (notice, message): follow the design system and the animate skill; review on
  `/style-guide` in both languages before wiring them in.
