# PackUp — Build Brief for Cursor

You are working on **PackUp**, a live B2B packaging marketplace for Qatar and the
GCC. It connects buyers (restaurants, retailers, manufacturers) with verified
packaging factories.

There is an existing, working codebase. **Your job is two things:**

1. **Harden and improve what already exists** — it was built fast and has known gaps.
2. **Build the customer-facing e-commerce storefront** — the part where a buyer
   actually browses, compares and orders. This is the bulk of the work.

Do not rewrite the backend. Do not change the database schema's existing
semantics. Extend.

---

## 0. Before you write a single line

Read the codebase first and build an accurate mental model. Do not trust this
document over the code — this brief describes intent, the code is the truth, and
it has moved since this was written.

Start here, in this order:

```
backend/prisma/schema.prisma          # the whole domain model — read it all
backend/src/main.ts                   # global prefix, CORS, boot-time guards
backend/src/*/[name].controller.ts    # the real API surface
web/lib/api.ts                        # the HTTP client every page must use
web/lib/auth.ts                       # token storage
web/lib/currency.ts                   # money formatting
web/app/                              # existing routes
```

Then run the API and open **`http://localhost:3000/docs`** — Swagger is generated
from the code with the `@nestjs/swagger` CLI plugin, so it is always current.
`http://localhost:3000/docs-json` gives you the raw OpenAPI spec; consider
generating a typed client from it rather than hand-writing types.

When something in this brief contradicts the code, the code wins. Say so rather
than silently following the brief.

---

## 1. The stack

| Layer | Technology |
|---|---|
| Backend | NestJS 10, Prisma 5.22, PostgreSQL 16 |
| Web | Next.js 14 (App Router), Tailwind CSS, TanStack Query |
| Mobile | React Native / Expo (exists, not your concern unless asked) |
| Auth | JWT access tokens (15 min) + rotating refresh tokens (60 days) |
| Deploy | Docker images → Azure App Service for Containers |

It is a **modular monolith**, deliberately — not microservices. Keep it that way.
Each domain lives in its own NestJS module under `backend/src/`.

Existing modules: `addresses`, `admin`, `auth`, `cart`, `categories`, `common`,
`delivery`, `factories`, `installments`, `meta`, `notifications`, `orders`,
`payment-terms`, `payments`, `products`, `purchase`, `quotations`, `rfq`,
`settings`, `users`, `wishlist`.

---

## 2. Conventions you must not break

These are the things that will silently break the app if you ignore them. Several
have already caused production-shaped bugs once.

### API versioning
Every API route sits under a **`/v1` global prefix**, set in `main.ts`.
`/uploads/*`, `/docs` and `/docs-json` are deliberately excluded.

The reason: published mobile apps cannot be force-updated, so a released app will
call `/v1` forever. Anything that changes a response shape goes to `/v2`, never
edits `/v1` in place.

In the web client, `web/lib/api.ts` already handles this — `API_BASE` is
`${ORIGIN}/v1` for API calls, while `API_BASE_URL` stays unprefixed for
`/uploads/...` file URLs. **Call `api()` / `get()` / `post()` from that module.
Never write a raw `fetch` to the API in a page or component.** A bug where the
prefix was added to the backend but not the client made every single web request
404; don't recreate it.

### Authentication
`web/lib/api.ts` already implements: attach access token → on 401, refresh once
(shared in-flight promise so parallel requests don't each rotate the token) →
retry the original request → on refresh failure, clear tokens.

Reuse it. Do not add a second auth path, a second token store, or a per-page
refresh. Tokens live in `localStorage` as `pc_token` and `pc_refresh`.

Logging out must call `POST /v1/auth/logout` with the refresh token so it is
revoked server-side. Clearing localStorage alone leaves a valid refresh token in
the wild.

### Currency
**Everything is Qatari Riyal (QAR).** There is a single formatter,
`formatQAR()` in `web/lib/currency.ts`. Use it everywhere — tables, cards,
invoices, totals, schema.org `priceCurrency`, email copy, PDF output.

Never hardcode `$`, `USD`, `QR`, or `Intl.NumberFormat` inline. The codebase was
converted from USD once already and stray dollar signs are a regression.

### Money arithmetic
Prices are `Decimal` in Postgres. When splitting a total across payment
installments, **work in integer hundredths (fils)** and let the last line absorb
the remainder, so the parts reconcile to the total exactly. See
`backend/src/installments/installments.service.ts` — follow that pattern, don't
invent a new one with floats.

### Ownership checks
Every endpoint that reads or mutates a record must verify the caller owns it.
Several holes were found and fixed here already: order status transitions,
notification reads, delivery updates, client-supplied payment amounts, and a
leak where buyers could see competitors' quoted prices.

When you add an endpoint, assume someone will call it with another company's ID.
Write the guard.

### Business rules that live in the data
Do not re-derive these in the UI. Read them from the product and enforce them in
both places:

- `moq` — minimum order quantity. An order below it is invalid.
- `price` — **null means RFQ-only.** The factory has not opted into instant buy.
- `directPurchaseThreshold` — the maximum quantity purchasable directly at
  `price`. Above it, the buyer must submit an RFQ instead. Null (even with a
  price set) effectively means RFQ-only.
- `stockStatus` — `available` / `limited` / `out_of_stock`.
- `priceTiers` — volume pricing. Show the tier table and apply the correct tier.

Cart eligibility is re-checked at list time **and again at checkout**, because a
factory can change a price or deactivate a product while an item sits in someone's
cart. Keep that.

### Orders split per factory
One cart can span several factories. Checkout creates **one order per factory**,
because each factory only ever fulfils its own. Direct purchases are implemented
as an already-accepted RFQ + Quotation created in one step, so every downstream
feature (order stepper, payments, notifications, admin views) works unchanged.
Preserve that design — don't add a parallel order-creation path.

---

## 3. The domain, briefly

**Order lifecycle:**
`QUOTATION → ACCEPTED → PAYMENT → PRODUCTION → READY → DELIVERED → COMPLETED`
(plus `CANCELLED`). `DELIVERED → COMPLETED` happens when the buyer confirms
receipt.

**Two routes to an order:**
1. **RFQ** — buyer posts a request, factories quote, buyer accepts one → order.
2. **Direct purchase** — buyer buys at list price within MOQ and threshold → order,
   no negotiation.

**Payments** are bank transfer, not an online gateway (a deliberate decision to
avoid transaction fees). The system issues installments against an order
according to a `PaymentTermsTemplate` assigned to the buyer:

- Each line has a `trigger` (`ON_ORDER`, `DAYS_AFTER_ORDER`, `ON_READY`,
  `DAYS_AFTER_READY`, `ON_DELIVERY`, `DAYS_AFTER_DELIVERY`) and a `gate`
  (`NONE`, `PRODUCTION`, `DISPATCH`).
- A gate blocks the order progressing until that installment is paid.
- Terms are **snapshotted onto the order** when it is placed, so later changes to
  the template don't rewrite history.
- Deferred terms require **factory opt-in** (`Factory.acceptsDeferredPayment`,
  `maxDeferredExposure`), because the factory carries the credit risk. If the
  factory hasn't opted in, the system falls back to safer terms and reports why.
- Buyers overdue past a grace period are **blocked from placing new orders**.
- Buyers upload a transfer receipt as proof; an admin confirms or rejects it.

Read `installments.service.ts` and `payment-terms.service.ts` before touching
any of this.

---

## 4. Part One — improve what exists

Work through these before the storefront. They are small and they unblock the
rest.

### 4.1 Build the missing payment UI (highest value)
The installments engine, its API and a daily overdue cron all work. **There is no
interface for any of it** — it is reachable only through Swagger. Build:

- **Admin → Payment terms**: create/edit templates, add lines with trigger, gate
  and percentage, validate that percentages sum to 100, assign a template to a
  buyer company, set credit limits.
- **Admin → Reconciliation queue**: installments awaiting confirmation, with the
  uploaded proof visible inline, and confirm / reject with a reason.
- **Buyer → Invoices**: all installments across orders, status, due date, amount,
  reference number, upload proof, and a clear "you are blocked from ordering
  until X is paid" state.
- **Factory → Deferred payment settings**: the opt-in toggle and exposure cap,
  with plain-language explanation of what accepting means.
- **Quote-time terms preview**: when a buyer views a quotation, show the payment
  schedule they'd get, including the fallback reason if their assigned terms
  were downgraded.

### 4.2 Move uploads to object storage
Uploads currently write to local disk via `UPLOADS_ROOT` in
`backend/src/common/uploads.util.ts` (overridable with `UPLOADS_DIR`). On Azure
this survives only because it points at `/home`. Move to **Azure Blob Storage**
with time-limited signed URLs for KYC documents, which should not be publicly
readable. Keep the existing `/uploads/...` URL shape working, or migrate
existing records.

### 4.3 Wire a real email/SMS provider
`backend/src/auth/otp.service.ts` has a `deliver()` method with three modes
(`OTP_DELIVERY=response|log|provider`). Implement the `provider` branch —
Resend or SendGrid for email, Twilio for SMS. The structure is already there;
fill in the call. **Codes must never be logged in `provider` mode.**

Then add transactional emails generally: order confirmation, quote received,
order status changes, installment due and overdue reminders.

### 4.4 Add automated tests
There is almost no test coverage. Prioritise, in this order:
money-splitting in installments; terms resolution and factory opt-in fallback;
MOQ and direct-purchase-threshold enforcement; ownership guards on every
endpoint; the cart re-validation path; order status transition legality.

### 4.5 General hardening
- Rate limiting exists on auth endpoints (`@nestjs/throttler`, 5/min). Extend it
  to RFQ creation, OTP resend and checkout.
- Add structured logging with a request ID; `console.log` is not enough in
  production.
- Add a proper error boundary and a typed error shape across the web app.
- Audit for N+1 Prisma queries on list endpoints.

---

## 5. Part Two — the customer storefront

This is the main deliverable. Today the buyer experience lives inside a portal
behind a login (`/buyer/*`) that looks like an internal tool. What's needed is a
**public, browsable, SEO-indexable storefront** that a buyer finds on Google,
explores without an account, and converts in.

Build it under `web/app/(storefront)/` as a route group with its own layout,
separate from the existing `/buyer`, `/factory` and `/admin` portals. There is a
`/store` and `/store/[id]` route already — absorb or replace it, don't leave two
competing catalogues.

### 5.1 Public pages

**Home** `/`
Hero with rotating banners (admin-manageable), top categories as a visual grid,
featured and new products, "shop by industry" (food service, retail, pharma,
logistics), a verified-factory spotlight, trust signals (verified suppliers,
Qatar-based, MOQ-friendly), and a clear split between "Buy now" and "Request a
quote" as the two ways to transact.

**Category / catalogue** `/products` and `/category/[slug]`
Server-rendered, paginated, filterable. Filters: category tree, price range,
MOQ range, lead time, material and other attributes, factory, stock status,
and "available for instant purchase" vs "quote only". Sort by relevance, price,
MOQ, lead time, newest. Grid and list views. Filters must live in the URL so a
filtered view is shareable and indexable.

> There was a bug where the `category` URL parameter was used only for the page
> title and never passed to the product fetch, so category filtering silently did
> nothing. Verify filters actually reach the query.

**Product detail** `/product/[slug]`
Image gallery with zoom, full specification table, dimensions, attributes
(size, colour, material and whatever else the schema carries), the **price tier
table**, MOQ, lead time, stock status, factory card linking to their profile,
quantity selector that enforces MOQ and shows the live line total.

The primary action is conditional and must be exactly right:
- Price set, quantity within MOQ and threshold → **Add to cart / Buy now**
- Price null, or quantity above threshold → **Request a quote**, with the
  quantity carried into the RFQ form
- Inactive or out of stock → disabled, with the reason stated

Plus: related products, recently viewed, share, add to wishlist, downloadable
spec sheet.

**Search** `/search`
Full-text across product name, description, specs and factory name. Autocomplete
in the header with category and product suggestions. Handle the empty state well —
suggest categories and offer "post an RFQ instead".

**Factory / supplier profile** `/supplier/[slug]`
Public page: logo, description, verification badge, location, capabilities,
certifications, their product catalogue, lead times, whether they accept direct
purchase. This is a real SEO asset — factories will share it.

**Content pages**
`/about`, `/how-it-works` (separate buyer and factory explanations),
`/contact` (working form), `/faq`, `/terms`, `/privacy`, `/shipping-returns`,
`/become-a-supplier` (factory acquisition landing page with its own CTA).

### 5.2 Commerce flow

**Cart** `/cart`
Line items grouped by factory, with each group's subtotal and lead time. Quantity
editing that re-validates MOQ and threshold live. Clear flagging of ineligible
items with the reason (below MOQ, over threshold, no longer available, price
changed). Order summary. Save-for-later. Persist for logged-out users in
localStorage and merge into the server cart on login.

**Checkout** `/checkout`
Multi-step with visible progress, resumable:
1. **Delivery** — pick a saved address or add one; show the delivery area/emirate
2. **Payment terms** — show the resolved installment schedule for this buyer,
   each line's amount, trigger and due date, and the bank transfer instructions.
   If terms fell back from the assigned template, say so plainly and why.
3. **Review** — per-factory order breakdown, totals, lead times, terms
   acceptance checkbox
4. **Place order**

Block checkout with a clear explanation if the buyer is overdue on an
installment, listing which invoices. Guest checkout is not possible — B2B orders
need a company — so route a logged-out user to register, then return them to
checkout with the cart intact.

**Order confirmation** `/order/[id]/confirmation`
Order number(s), what happens next, the payment schedule with the first amount
due, bank transfer details with a copy button, and the reference number to quote
on the transfer.

**Request a quote** `/request-quote`
Standalone and prefillable from a product. Multi-line (several products in one
RFQ), delivery address, required-by date, notes, attachments. Confirmation
explaining that factories will respond and where to watch for it.

### 5.3 Customer account `/account`

**Overview** — open orders, pending quotes, amounts due, recent activity.

**Profile** — personal details, avatar, change password, change phone with OTP.

**Company** — company details, trade licence, tax ID, team members.

**Addresses** — full CRUD, set default, label each (warehouse, branch, office).

**Orders** — list with status filter and search; detail page with a **visual
status timeline** (`QUOTATION → ACCEPTED → PAYMENT → PRODUCTION → READY →
DELIVERED → COMPLETED`), line items, documents, the payment schedule, delivery
details, confirm-receipt action, and reorder.

**Quotes / RFQs** — list by status; detail showing **side-by-side quote
comparison** across factories with price, lead time, MOQ and notes, and accept.
Do not expose other factories' prices to a factory — that leak has been fixed
once.

**Invoices & payments** — every installment with status, due date, amount,
reference; upload transfer proof; download invoice PDF; a prominent overdue
warning when ordering is blocked.

**Wishlist** — saved products, move to cart, share.

**Notifications** — list, mark read/unread without opening, click through to the
relevant record (`Notification.link` already carries the destination).

**Settings** — notification preferences, language, logged-in devices with the
ability to revoke a session.

### 5.4 Supporting work

- Branded **404** and **500** pages, genuine empty states for every list, and
  loading skeletons rather than spinners.
- A **cookie consent** banner if you add analytics.
- Admin screens to manage homepage banners, featured products and content pages
  — don't hardcode marketing content.

---

## 6. Cross-cutting requirements

### Arabic and RTL
This is Qatar. Build **bilingual English/Arabic from the start** with full RTL
layout support — `next-intl` or equivalent, locale-prefixed routes
(`/en/...`, `/ar/...`), `dir="rtl"` handling, and Tailwind logical properties
(`ms-`/`me-`, `ps-`/`pe-`) instead of `ml-`/`mr-`. Retrofitting RTL later is
painful; doing it now is nearly free.

### SEO
Server-render every public page. Per-page metadata, Open Graph, canonical URLs,
`sitemap.xml`, `robots.txt`, and JSON-LD structured data (`Product` with
`priceCurrency: "QAR"`, `Organization`, `BreadcrumbList`). Clean, slug-based URLs
— not UUIDs in the address bar where a slug will do.

### Design system
There is an admin-configurable three-colour theme driven by CSS variables
(`/admin/theme`, `SiteSettings`). The storefront must honour it. Build on the
existing Tailwind design tokens rather than introducing a second styling approach.

Visual direction: clean, trustworthy, industrial-modern. B2B buyers want
specifications, pricing clarity and credibility signals, not consumer-retail
gloss. Reference point for category structure and product presentation:
hotpackglobal.com.

### Accessibility
WCAG 2.1 AA. Keyboard navigable, visible focus states, proper labels, adequate
contrast, screen-reader-sane. Not optional on a commercial site.

### Performance
Target Lighthouse 90+ on mobile. `next/image` with correct sizing, lazy loading
below the fold, no layout shift, route-level code splitting. Cache catalogue
queries properly with TanStack Query.

### Responsive
Mobile-first. A large share of GCC B2B buyers browse on phones. Test at 360px.

---

## 7. New backend work the storefront needs

Add these as new endpoints under `/v1` — don't change existing response shapes.

- **Public catalogue**: unauthenticated product list and detail, excluding
  anything only a logged-in buyer should see.
- **Search and faceting**: full-text search with filter counts, properly
  paginated. Use Postgres full-text search before reaching for a search service.
- **Public factory profiles**: a safe, public projection of `Factory`.
- **Homepage content**: banners, featured products, category highlights — extend
  `SiteSettings` or add a small CMS-ish model, and give admin a UI for it.
- **Slugs**: add a unique, indexed slug to `Product`, `Category` and `Factory`,
  with a backfill migration. Keep ID-based lookups working.

Every schema change is a **new Prisma migration**, committed. Never edit an
applied migration.

---

## 8. How to work

**Order of implementation.** Don't build it all before anything runs:
1. Payment UI (Part One, §4.1) — it unblocks real use today
2. Backend additions for the storefront (§7)
3. Public pages: home, catalogue, product detail, search
4. Cart and checkout
5. Account area
6. Content pages, SEO, Arabic/RTL
7. Hardening, tests, performance

**Work in vertical slices.** One complete, working page beats six half-built ones.
Each slice: backend endpoint → typed client → page → loading and empty states →
error handling → responsive check.

**Verify, don't assume.** Run the build before you claim something works. Run the
app and click the path you changed. `tsc --noEmit` alone has missed real breakage
in this codebase.

**Don't break what works.** The factory and admin portals are in use. Before
changing shared code (`web/lib/api.ts`, `web/components/AppShell.tsx`, anything in
`backend/src/common/`), check every consumer.

**Ask rather than guess** on: anything that changes money handling, anything that
changes an existing API response shape, and anything that touches the
factory-opt-in credit-risk logic. Those have real commercial consequences and the
decisions behind them were deliberate.

**Commit in logical units** with messages that say why, not just what.

---

## 9. Definition of done

A feature is finished when:

- It works on mobile at 360px and on desktop
- It works in both English and Arabic, including RTL layout
- Loading, empty and error states all exist and are designed
- All money is formatted through `formatQAR()`
- All API calls go through `web/lib/api.ts`
- New endpoints have ownership checks and Swagger annotations
- The production build passes clean
- Public pages are server-rendered with correct metadata
- Nothing in the existing portals regressed

---

## 10. Known limitations to be aware of

- The mobile app's auth layer predates refresh tokens and still assumes a single
  token. It will need updating; coordinate before changing auth responses.
- Reviews and ratings don't exist. Worth adding, but out of scope unless asked.
- There is no analytics. Add it if you build the cookie banner.
- Multi-currency is not supported and should not be added. QAR only.
