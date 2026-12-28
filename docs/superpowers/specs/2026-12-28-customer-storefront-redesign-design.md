# Customer Storefront Redesign — Design

Date: 2026-12-28
Status: awaiting approval

## Intent

Make the customer side of CaterFlow look and work like a real catering
marketplace that people would trust and book through, instead of a
back-office dashboard. It should be credible to a real customer and impressive
to FYP evaluators. The visual direction chosen is **B · Fresh Marketplace**
(white, fresh green, bold modern font, big centred search, trust badges, card
grids) — the mockup is in `.superpowers/brainstorm/` (not committed).

## Goals

- Anyone can browse caterers and packages **without an account**; sign-in is
  asked for only when requesting a quote, chatting, or viewing their own
  quotations/orders.
- One consistent look across every customer page (shared colours, type,
  spacing and components).
- Shop-style navigation: top bar on desktop, bottom tabs on phones. Works from
  360px wide upward with no horizontal scrolling.
- **Real reviews**: after an order is completed, the customer can rate it
  1–5 with a comment; ratings show on caterer cards and caterer pages.
- The storefront looks populated out of the box (demo caterers, packages and
  reviews in the seed data).

## Non-goals

- Provider and super-admin dashboards (round two). They must keep working
  exactly as now, with the current sidebar `Navbar.vue`.
- Availability calendars, delivery-zone logic, halal certification data,
  promotions/coupons, wishlists.
- Changes to the quote → accept → pay → order flow or to payment logic.
- SEO / server-side rendering / deployment (the app stays localhost-only).
- Editing or deleting reviews, provider replies to reviews.

## Anti-goals (would make this a failure even if it works)

- Breaking or restyling provider/admin pages by accident.
- Invented numbers shown as live facts (e.g. a hard-coded "120+ caterers").
  Counts shown on the page come from the database.
- A login wall in front of browsing.
- A generic template look, or `alert()` pop-ups on customer pages.

## Constraints

- Vue 3 (Options API, as the codebase uses), Pinia, vue-router 4, Vite.
  Express + Mongoose backend. Local MongoDB.
- **No new UI/CSS libraries** (decided approach, below). Fonts may load from
  Google Fonts; icons are inline SVG.
- Existing API contracts used by provider/admin pages must not change shape.
- Global CSS in `src/assets/main.css` (e.g. `margin-left: 260px` on legacy
  container classes) must not leak into new pages: new pages do not use those
  class names.

## Approaches considered

| | Approach | Trade-off |
|---|---|---|
| **A (picked)** | Own design system in plain CSS: CSS variables + ~12 reusable components | No new dependencies, isolated from provider/admin pages, fully distinctive look. More hand-work. |
| B | Tailwind CSS | Fast and consistent, but its global reset restyles the untouched provider/admin pages; two styling systems side by side. |
| C | Component library (PrimeVue / Vuetify) | Fastest for complex widgets, but generic look, heavy, theming fights the chosen direction. |

Picked **A** because it is the only option that delivers a distinctive look
without breaking the pages left for round two.

## Design

### 1. Design system

`src/styles/tokens.css` (imported once in `main.js`), CSS variables on
`:root` (harmless to legacy pages, which don't use them):

- Colour: primary green `#16a34a` (hover `#15803d`, tint `#dcfce7`,
  hero wash `#ecfdf3`), ink `#0f172a`, slate text `#475569` / muted
  `#64748b`, borders `#e2e8f0` / `#eef2f6`, rating amber `#f59e0b`,
  danger `#dc2626`, warning `#d97706`, info `#2563eb`, page background `#fff`
  and subtle surface `#f8fafc`.
- Type: **Plus Jakarta Sans** (400/500/600/700/800). Scale 12/14/16/18/22/28/40.
  Headings 800 weight with slight negative letter-spacing.
- Radius 8 / 12 / 16 / pill; shadows sm / md / lg; 4px spacing scale;
  breakpoints 480 / 768 / 1024 / 1280; content max-width 1200px.
- Visible focus ring (green, 3px) on all interactive elements; text contrast
  at least WCAG AA.

Components in `src/components/ui/` (prefix `Ui`): `UiButton` (primary,
secondary, ghost, danger; sm/md/lg; loading state), `UiInput`, `UiSelect`,
`UiTextarea` (label, hint, inline error), `UiCard`, `UiBadge`, `UiModal`
(focus trap, Esc to close), `UiRating` (display, and 1–5 input),
`UiEmptyState`, `UiSkeleton`, `UiToast` + a small toast store (replaces
`alert()` on customer pages), `UiIcon` (inline SVG set).

Layout: `src/layouts/CustomerLayout.vue` — top bar (logo, Caterers, How it
works; right side: Sign in / Join, or account menu with My Quotations, My
Orders, Messages, Sign out, with quotation and unread-chat badges), footer,
and a bottom tab bar under 768px (Home · Caterers · Quotes · Orders · Chat).
Customer pages render inside it; provider/admin pages keep `Navbar.vue`.
Logged-in providers/admins who visit public pages see a "Dashboard" link
instead of the account menu.

### 2. Pages and routes

| Route | Access | Page |
|---|---|---|
| `/` | public | **Landing**: hero with search (where / when / guests) → `/caterers?location=&date=&guests=`; trust row (verified caterers, quote within 24h, secure FPX/card); "How it works" in 3 steps; top-rated caterers (6); popular packages; live counts (caterers, packages, completed events, reviews); "Become a caterer" banner → `/register?role=cateringProvider`; footer. |
| `/caterers` | public | **Caterer list**: filters (location text, guest count, max price per pax, minimum rating), sort (top rated, lowest price, newest), result cards (banner, logo, name, ★ rating (count), area, "from RM x/pax", package count), result count, empty state with "clear filters". Filtering is client-side on the list endpoint; filters live in the URL query. |
| `/caterers/:id` | public | **Caterer profile**: banner + logo, name, rating, area, about, operating days/hours, gallery, packages grid, reviews (10 at a time, "load more"), "Message caterer" (sign-in required). |
| `/packages/:id` | public | **Package page**: image, price, pax range, discount rule, what's included (dish limits), add-ons (waiters, venue), food choices by category (same selection rules as today's `Menu.vue`); sticky side panel (stacks below on mobile) with event date (not in the past), time, location, guests (within package limits), add-ons, remarks, live price estimate (same formula as today), **Request quote**. A guest who clicks it is sent to `/login?redirect=…`; the form is kept in `sessionStorage` and restored on return. Date/location/guests from the search pre-fill the form. |
| `/login`, `/register`, `/forgot-password`, `/reset-password` | public | Split screen: form left, food photo right (photo hidden on mobile). Login honours `?redirect=` (only same-site paths). Register keeps the customer/provider toggle and the provider document upload; `?role=cateringProvider` preselects provider. |
| `/quotations` | customer | Restyled: status tabs, cards, detail drawer, accept/reject, "Pay now" → payment. |
| `/orders` | customer | Restyled; completed orders show **Write a review** (or "Reviewed ★4"). |
| `/payment`, `/payment/success/:orderId` | customer | Restyled; order summary card, trust badges, method cards (card / FPX / GrabPay / bank transfer). Logic unchanged. |
| `/chat` | customer | Restyled inside the layout; logic unchanged. |

Redirects: `/home` → `/`, `/menu` → `/caterers` (`/menu?providerId=X` →
`/caterers/X`), `/cart` and `/checkout` → `/caterers` (Cart/Checkout views
deleted). The router guard sends unauthenticated users on protected routes to
`/login?redirect=<path>`. After login: customers go to the redirect target or
`/`; providers/admins go to their dashboards as today. Logout returns to `/`.
The AI chat widget stays on customer pages, restyled green.

### 3. Backend: public caterer data

- `GET /api/caterers` → approved, active providers only: `_id`,
  `businessName`, `logo`, `banner`, short `aboutUs`, area (from `address`),
  `operatingDays`, `operatingHours`, `packageCount`, `minPricePerPax`
  (per-pax packages; lump-sum price ÷ its included pax), `rating` (average,
  1 decimal), `reviewCount`, `createdAt`. No email, phone, bank or documents.
- `GET /api/caterers/:id` → the same plus `gallery` and its packages;
  404 if not approved/active.
- `GET /api/caterers/stats` → counts of approved caterers, packages, completed
  orders, reviews (for the landing page).
- `GET /api/menu/packages` and `/packages/:id`: only packages of approved,
  active providers for public callers; `/packages/:id` populates the provider
  (`businessName`, `logo`) and returns its foods. Provider-side calls with
  `providerId` keep working.
- `GET /api/provider/public/:providerId` (bank details for the payment page)
  starts requiring sign-in; it currently exposes bank details to anyone.

### 4. Backend: reviews

- Model `Review`: `orderId` (unique), `providerId`, `userId`, `rating`
  (integer 1–5), `comment` (optional, max 1000 chars), `customerName`
  (first name + initial, snapshot), `createdAt`.
- `POST /api/reviews` `{ orderId, rating, comment }`: signed-in customer who
  owns the order; order status `completed`; one review per order (409 on a
  second); 400 for bad rating/comment.
- `GET /api/caterers/:id/reviews?page=` (public, newest first, 10 per page).
- `GET /api/reviews/mine` → the customer's reviews (so Orders can show
  "Reviewed").
- Ratings are aggregated from reviews when caterer data is requested (no
  stored totals).
- Comments are plain text; the UI never renders them as HTML.

### 5. Demo data (seed)

`npm run seed` additionally creates 4–5 approved demo caterers (Malaysian
cuisines: Malay kenduri, Chinese banquet, Indian, healthy corporate, fusion),
each with a logo/banner, about text, operating hours, 2–3 packages and food
items, plus demo customers, completed orders and 3–8 reviews per caterer.
Images are Unsplash URLs; when an image fails to load the UI shows a
coloured placeholder with the caterer's initials. The seed output and README
label this as **demo data for local use**; demo reviews must be removed
before any real launch.

### 6. Behaviour rules across customer pages

- Loading skeletons, empty states, and error states with a Retry button.
- Inline form validation; server messages shown in toasts or under fields.
- Prices formatted `RM 1,234.00`; dates `20 Sep 2027`.
- Images lazy-load and have alt text; layout holds without them.

### 7. Verification

- Backend: extend the API audit with caterer endpoints (no private fields
  leaked, unapproved caterers hidden) and review rules (owner only, completed
  only, one per order, rating bounds).
- Frontend: crawl every customer and public page at desktop (1280px) and
  phone (375px) widths with no console errors or horizontal scroll; guest
  "request quote" → login → form restored → quote submitted; completed order
  → review → rating appears on the caterer page.
- Provider and admin pages still load with no errors (regression crawl).
- `vite build` passes.

## Calls made on the user's behalf (check these)

- Reviews are real (feature + seeded demo reviews), interpreting "build dummy
  review" as both.
- Demo caterers added to the seed so the marketplace isn't empty.
- Old Cart/Checkout pages deleted; login moves from `/` to `/login`.
- No halal badge (no halal data exists); cards show real facts instead.
- The provider bank-details endpoint becomes sign-in only.
- "Area" on cards = the last two comma-separated parts of the caterer's
  address (e.g. "Shah Alam, Selangor"); location search matches anywhere in
  the address, case-insensitive.
- `Home.vue` and `Menu.vue` are replaced by the new Landing, Caterer list,
  Caterer profile and Package pages (their working logic — provider loading,
  food selection, price estimate, quote submission — is carried over).

## Left to the builder

Exact copy text, icon drawings, section spacing, animation details, and the
order in which pages are rebuilt.
