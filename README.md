<div align="center">

<img src="src/app/icon.svg" width="76" alt="Zahra flower mark">

# Zahra زهرة

**A bilingual flower shop, in English and Arabic.**

Hand-tied bouquets, single stems and plants, ordered for a chosen day and time,<br>
with every page written in both languages and Arabic laid out right to left.

[Live demo](https://zahra-florist.vercel.app) · [Demo login](#try-the-live-demo) · [Screenshots](#screenshots) · [Run it locally](#run-it-locally)

<br>

<img src="docs/screenshots/home-en.jpg" alt="Zahra home page in English: a florist's studio full of flowers by a sunlit window, with the heading 'Bouquets tied by hand, delivered on your day'">

</div>

## About

Zahra is a complete online flower store, built end to end as a portfolio project. A customer can
browse bouquets by category or occasion, choose a delivery day and time slot, pay by card or cash on
delivery, and follow the order until it reaches the door. The studio runs everything from its own
admin panel: orders, products and photos, stock, delivery slots, coupons, reviews and a sales
dashboard.

Both languages are first-class. Every word, email and error message exists in English and Arabic;
the Arabic site mirrors the whole layout right to left, and the logo pairs the two scripts:
**Zahra زهرة**, "flower".

> [!NOTE]
> This is a demonstration store. Card payments run in Stripe's test mode, so no money is taken and
> no flowers are delivered.

## Try the live demo

**[zahra-florist.vercel.app](https://zahra-florist.vercel.app)**

| Account  | Email              | Password        |
| -------- | ------------------ | --------------- |
| Customer | `demo@example.com` | `ZahraDemo2026` |

- **Or log in with Google** to make an account of your own.
- **Paying by card:** use Stripe's test card `4242 4242 4242 4242`, any future date and any CVC.
  Cash on delivery works too.
- Email sign-up can't send its verification email on the demo, so use the shared demo account
  (please leave its password as it is) or Google.
- The admin panel is private; it is shown in the [screenshots](#the-studio-admin) below.

## Screenshots

|                 English                 |                 العربية                 |
| :-------------------------------------: | :-------------------------------------: |
| ![Home page](docs/screenshots/home-en.jpg) | ![الصفحة الرئيسية](docs/screenshots/home-ar.jpg) |
| ![Shop with filters](docs/screenshots/shop-en.jpg) | ![المتجر مع عوامل التصفية](docs/screenshots/shop-ar.jpg) |
| ![Product page](docs/screenshots/product-en.jpg) | ![صفحة المنتج](docs/screenshots/product-ar.jpg) |
| ![Occasions](docs/screenshots/occasions-en.jpg) | ![المناسبات](docs/screenshots/occasions-ar.jpg) |
| ![Order tracking](docs/screenshots/order-en.jpg) | ![تتبع الطلب](docs/screenshots/order-ar.jpg) |

### On a phone

<p align="center">
  <img src="docs/screenshots/phone-home-en.jpg" width="23%" alt="Home page on a phone, in English">
  <img src="docs/screenshots/phone-home-ar.jpg" width="23%" alt="Home page on a phone, in Arabic">
  <img src="docs/screenshots/phone-product-en.jpg" width="23%" alt="Product page on a phone, in English">
  <img src="docs/screenshots/phone-product-ar.jpg" width="23%" alt="Product page on a phone, in Arabic">
</p>

### The studio admin

|                 English                 |                 العربية                 |
| :-------------------------------------: | :-------------------------------------: |
| ![Admin dashboard](docs/screenshots/admin-dashboard-en.jpg) | ![لوحة الإدارة](docs/screenshots/admin-dashboard-ar.jpg) |

## Features

**Shopping**

- Categories and eight occasions, search by name, filters for occasion, colour and price, and sorting
- Product pages with a swipeable gallery, notes on each flower's scent, meaning and care, and live stock
- A wishlist, and reviews with ratings and photos once the studio approves them

**Ordering**

- A cart for guests and accounts, merged when a guest logs in
- Delivery on a chosen day in a Morning, Afternoon or Evening slot, each with a limited capacity
- Gift messages, coupons, and card payment through Stripe or cash on delivery
- An order timeline from placed to delivered, and branded emails in the customer's language

**Accounts**

- Email sign-up with verification and password reset, or Google login
- Saved delivery addresses and details in "My account"

**The studio admin**

- A sales dashboard: revenue, orders per day, top products, orders by status and stock alerts
- Orders, products and photos, stock, delivery slots, coupons, review approval and customers

**Two languages, done properly**

- Every word in English and Arabic, and a full right-to-left layout built with logical CSS
- One set of number, date and price rules for both, and the chosen language is remembered

**Care in the details**

- Accessible, search-friendly in both languages, and secure by default (server-side checks, rate
  limits, secure cookies)
- Calm motion that respects "reduce motion", and a logo flower that opens when you point at it

## Tech stack

| Area | Tools |
| --- | --- |
| Framework | [Next.js 16](https://nextjs.org) (App Router, Server Actions), React 19, TypeScript (strict) |
| Languages | [next-intl](https://next-intl.dev), right-to-left layout with logical Tailwind utilities |
| Design | [Tailwind CSS 4](https://tailwindcss.com), [shadcn/ui](https://ui.shadcn.com) on Radix, [Lucide](https://lucide.dev) icons, Alexandria and IBM Plex fonts |
| Data | PostgreSQL 17, [Prisma 7](https://www.prisma.io), [Zod 4](https://zod.dev) |
| Auth | [Better Auth](https://www.better-auth.com) with email and Google |
| Payments | [Stripe](https://stripe.com) Checkout (test mode) |
| Email | [Resend](https://resend.com) |
| Images | [sharp](https://sharp.pixelplumbing.com) for uploads and photo preparation |
| Testing | [Vitest](https://vitest.dev) and [Playwright](https://playwright.dev) with axe |
| Hosting | [Vercel](https://vercel.com) and [Neon](https://neon.tech) Postgres |

## How it's built

- **Spec first.** Each of the 22 features has its own specification, plan, research notes and
  contracts in [`specs/`](specs/), written with [Spec Kit](https://github.com/github/spec-kit)
  before any code. The project's principles live in
  [`.specify/memory/constitution.md`](.specify/memory/constitution.md).
- **Business rules are pure functions.** Prices, stock, delivery slots, coupons and order statuses
  are plain, unit-tested modules; database writes sit apart in their own store files. Every price is
  an integer amount of the smallest currency unit, added up in one place.
- **Well tested.** Over 1,200 unit tests and over 500 end-to-end tests in a real browser, covering
  checkout, payments, stock races, both languages and accessibility.
- **Guard tests keep the rules.** The checks fail on text written straight into the code, on a
  translation that exists in only one language, on left/right CSS that would break Arabic, and on
  numbers or dates formatted outside the shared helpers.

## Run it locally

You need **Node.js 24**, **npm** and **Docker** (for PostgreSQL).

```bash
git clone https://github.com/ziyadalawami/zahra-flowers.git
cd zahra-flowers
npm install

# Settings: copy the example, then fill in the two secrets below
cp .env.example .env.local
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
#   paste one result as BETTER_AUTH_SECRET and another as PAYMENT_WEBHOOK_SECRET

# Database: start PostgreSQL, create the tables and add the sample flowers
docker compose up -d db
npm run db:migrate
npm run db:seed

npm run dev
```

Open [localhost:3000](http://localhost:3000). Locally, nothing outside your computer is needed:

- **Emails** are printed in the terminal, links included (`EMAIL_TRANSPORT=log`).
- **Payments** go through a built-in stand-in for Stripe (`PAYMENT_PROVIDER=fake`).
- **Google login** can use a built-in stand-in page: set `GOOGLE_LOGIN=fake`.
- **To open the admin panel**, sign up, verify the email from the terminal link, then run
  `npm run admin:grant -- you@example.com`.

### Useful commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Development server |
| `npm run build` / `npm run start` | Production build and server (the database must be running) |
| `npm run typecheck` | TypeScript checks |
| `npm run lint` | ESLint, including the bilingual and right-to-left rules |
| `npm run test` | Unit tests |
| `npm run test:e2e` | End-to-end tests against a production build (first run `npx playwright install chromium`) |

## Deployment

The live demo runs on Vercel and Neon, with Resend for email and Stripe in test mode. Every secret
lives in Vercel's settings, and each deploy applies the database migrations before it builds.

## Credits

- Photographs: generated with Google Gemini for this store, with no faces and no brand names; see
  [`src/assets/images/CREDITS.md`](src/assets/images/CREDITS.md)
- Fonts: [Alexandria](https://fonts.google.com/specimen/Alexandria) and
  [IBM Plex Sans / Sans Arabic](https://www.ibm.com/plex/), under the SIL Open Font License
- Icons: [Lucide](https://lucide.dev)
