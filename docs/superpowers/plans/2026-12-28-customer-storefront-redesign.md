# Customer Storefront Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn the customer side of CaterFlow into a public, marketplace-style storefront (Fresh Marketplace look) with real reviews and populated demo data, without touching provider/admin pages.

**Architecture:** Backend gains a public `caterers` router (summaries, profile, stats, reviews) and a `reviews` router; package endpoints only expose approved caterers. Frontend gains a plain-CSS design system (`src/styles/tokens.css` + `src/components/ui/Ui*.vue`), a `CustomerLayout` that wraps all customer routes as nested children, four new storefront pages, and restyled existing customer pages. Pure logic lives in `src/utils/*.js` and is unit-tested.

**Tech Stack:** Vue 3 (Options API), Pinia, vue-router 4, Vite 7, Vitest (new dev dependency, tests only); Express, Mongoose 8, Node 22 built-in `node:test`.

**Spec:** `docs/superpowers/specs/2026-12-28-customer-storefront-redesign-design.md`

## Global Constraints

- No new UI/CSS libraries. Fonts from Google Fonts only; icons are inline SVG. Vitest is the only new package (dev, tests only).
- Provider and super-admin pages keep working unchanged and keep `src/components/Navbar.vue`.
- New pages must not use the legacy container class names listed in `src/assets/main.css` (`.dashboard-container`, `.menu-container`, `.orders-container`, `.quotations-container`, `.checkout-container`, `.cart-container`, …).
- Colours: primary `#16a34a`, hover `#15803d`, tint `#dcfce7`, hero wash `#ecfdf3`, ink `#0f172a`, text `#475569`, muted `#64748b`, borders `#e2e8f0` / `#eef2f6`, rating `#f59e0b`, danger `#dc2626`, warning `#d97706`, info `#2563eb`, surface `#f8fafc`.
- Font: Plus Jakarta Sans 400/500/600/700/800. Type scale 12/14/16/18/22/28/40. Radius 8/12/16/pill. Breakpoints 480/768/1024/1280. Content max-width 1200px. Focus ring green 3px. Contrast WCAG AA.
- No `alert()` / `confirm()` and no `v-html` on customer pages; user text is rendered with `{{ }}` only.
- Prices `RM 1,234.00`; dates `20 Sep 2027`.
- Counts shown on the landing page come from `GET /api/caterers/stats`; no hard-coded marketing numbers.
- Public caterer data never includes email, phone, bank details or documents.
- Seed demo data is labelled "demo data for local use" in seed output and README.
- Every data-loading customer page has a loading skeleton, an empty state, and an error state with a Retry button.
- Images lazy-load (`loading="lazy"`), have alt text, and reserve their space so the layout holds without them.

## Review Focus

1. **A caterer with no packages or no reviews**: the card shows "New" and "Packages coming soon", never `NaN`, `RM 0.00` or "★ null". Pinned in Task 1 (`minPricePerPax`/`rating` are `null`) and Task 5 (`formatRM(null)` → `'—'`).
2. **A missing or broken logo/banner/photo URL**: a coloured placeholder with initials shows and the layout doesn't jump. Pinned in Task 5 (`initials()`) and checked in Task 9.
3. **The quote draft is stale, corrupt, or storage is blocked** (private window): the package page still works with an empty form. Pinned in Task 5 (`loadQuoteDraft` returns `null` on bad JSON or a throwing storage).
4. **A crafted `?redirect=` value** (`//evil.com`, `https://evil.com`, `/\evil.com`): login falls back to `/`. Pinned in Task 5 (`safeRedirect`).
5. **Hostile or oversized review text** (`<script>`, 1001 chars) or a direct URL to an unapproved caterer: stored and shown as plain text, rejected over 1000 chars, 404 for hidden caterers. Pinned in Task 1 and Task 2 tests.

---

## File Structure

Backend
- `backend/routes/caterers.js` (new): public caterer list, stats, profile, reviews list.
- `backend/routes/reviews.js` (new): create review, list my reviews.
- `backend/services/caterers.js` (new): builds caterer summaries (pricing, pax range, ratings).
- `backend/utils/area.js` (new): `deriveArea(address)`.
- `backend/models/Review.js` (new).
- `backend/routes/menu.js`, `backend/routes/provider.js`, `backend/server.js` (modify).
- `backend/seed.js` (modify), `backend/seed/demoData.js` (new): demo caterers, packages, foods, customers, reviews.
- `backend/tests/helpers.mjs`, `backend/tests/*.test.mjs` (new): API tests with `node:test` against the running server.

Frontend
- `src/styles/tokens.css`, `src/styles/base.css` (new).
- `src/components/ui/Ui{Button,Input,Select,Textarea,Card,Badge,Modal,Rating,EmptyState,Skeleton,Toast,Icon,Avatar}.vue` (new); `src/stores/toast.js` (new).
- `src/layouts/CustomerLayout.vue` (new), `src/components/storefront/{TopBar,SiteFooter,BottomTabs,CatererCard,PackageCard,ReviewList,ReviewForm,SearchBar}.vue` (new).
- `src/views/storefront/{LandingPage,CatererListPage,CatererProfilePage,PackagePage}.vue` (new).
- `src/utils/{format,pricing,redirect,caterers,quoteDraft}.js` (new) with tests in `src/utils/__tests__/`.
- `src/router/index.js`, `src/services/api.js`, `src/main.js`, `index.html` (modify).
- Restyle: `Login.vue`, `Register.vue`, `ForgotPassword.vue`, `ResetPassword.vue`, `Quotations.vue`, `Orders.vue`, `Payment.vue`, `PaymentSuccess.vue`, `Chat.vue`, `components/AIChatWidget.vue`.
- Delete: `Home.vue`, `Menu.vue`, `Cart.vue`, `Checkout.vue`, `Dashboard.vue` (not used by any route), `stores/cart.js` (only `Cart.vue` and `Navbar.vue` use it).

---

### Task 1: Backend test harness + public caterer endpoints

**Files:**
- Create: `backend/tests/helpers.mjs`, `backend/tests/caterers.test.mjs`, `backend/utils/area.js`, `backend/services/caterers.js`, `backend/routes/caterers.js`
- Modify: `backend/server.js` (mount `/api/caterers`), `backend/package.json` (`"test": "node --test tests/"`)

**Interfaces:**
- Produces: `tests/helpers.mjs` exports `API = 'http://localhost:5000/api'`, `call(method, path, token?, body?) -> {status, data}`, `login(email, password) -> token`, `uniq() -> string`, `ACCOUNTS = { customer:['customer@example.com','customer123'], provider:['provider@catering.com','provider123'], admin:['superadmin@catering.com','superadmin123'] }`.
- Produces: `deriveArea(address: string): string` — last two comma-separated non-empty parts, trimmed, joined by `', '`; `''` for empty input.
- Produces: `buildCatererSummaries(providers: UserDoc[]) -> Promise<CatererSummary[]>` where `CatererSummary = { _id, businessName, logo, banner, about, area, operatingDays, operatingHours, packageCount, minPricePerPax: number|null, paxRange: { min: number|null, max: number|null }, rating: number|null, reviewCount, createdAt }`. `about` = `aboutUs` cut to 160 chars with `…`. `minPricePerPax` = min over packages of `price` (per-pax) or `price / (minPax || 1)` when `isLumpSumPackage === true`, rounded to 2 dp. `paxRange.min` = smallest `minPax`, `paxRange.max` = largest `maxPax` (null if any package has no `maxPax`). `rating` = average of reviews to 1 dp (null when none). Ratings come from the `Review` model in Task 2; until then the service treats ratings as none (guard with `mongoose.models.Review`).
- Produces routes: `GET /api/caterers` → `CatererSummary[]` (approved + `isActive !== false` providers, newest first); `GET /api/caterers/stats` → `{ caterers, packages, completedOrders, reviews }`; `GET /api/caterers/:id` → `{ ...CatererSummary, aboutUs, gallery: string[], packages: Package[] }`, 404 `{message:'Caterer not found'}` if not approved/active; 400 for bad id (`validateObjectId`). `/stats` is registered before `/:id`.

- [ ] **Step 1: Write the failing tests** in `backend/tests/caterers.test.mjs`
  - `list hides private fields`: every item has no `email`, `phone`, `bankAccount`, `password`, `businessRegistration` keys; has `businessName`, `area`, `packageCount`.
  - `unapproved caterer hidden`: register a provider via `/auth/register` (pending) → not in list; `GET /caterers/<id>` → 404.
  - `caterer without packages`: same pending provider approved via `PUT /admin/providers/:id/approve` → list item has `packageCount === 0`, `minPricePerPax === null`, `rating === null`, `reviewCount === 0`.
  - `profile includes packages`: seeded provider's profile has `packages.length >= 1` and `gallery` array.
  - `stats are numbers`: all four keys are integers ≥ 0, `caterers >= 1`.
  - `bad id` → 400.
  - In the same file, unit-test `deriveArea` by importing `../utils/area.js`: `'12 Jalan Mawar, Seksyen 7, Shah Alam, Selangor'` → `'Shah Alam, Selangor'`; `'Kuala Lumpur'` → `'Kuala Lumpur'`; `''` → `''`; `' , Ipoh ,  Perak '` → `'Ipoh, Perak'`.

- [ ] **Step 2: Run to verify failure** — start backend (`npm start` in `backend/`), run `npm test` in `backend/`. Expected: FAIL (404 route / module not found).

- [ ] **Step 3: Implement** `utils/area.js`, `services/caterers.js` (one `Package.find({providerId: {$in}})` and one `Review.aggregate` grouped by `providerId`, no per-caterer queries), `routes/caterers.js`; mount in `server.js` before the `/api` 404 handler.

- [ ] **Step 4: Run tests** — restart backend, `npm test`. Expected: all PASS.

- [ ] **Step 5: Commit** — `git commit -m "Add public caterer endpoints and API test harness"` (stage only the files above).

---

### Task 2: Reviews

**Files:**
- Create: `backend/models/Review.js`, `backend/routes/reviews.js`, `backend/tests/reviews.test.mjs`
- Modify: `backend/routes/caterers.js` (add reviews list), `backend/server.js` (mount `/api/reviews`)

**Interfaces:**
- Consumes: `buildCatererSummaries` (Task 1) now picks up real ratings.
- Produces: `Review` schema `{ orderId (ObjectId, ref Order, required, unique), providerId, userId (required), rating (Number, required, integer 1–5), comment (String, trim, maxlength 1000, default ''), customerName (String), createdAt }`.
- Produces: `POST /api/reviews` (auth, customer) body `{ orderId, rating, comment? }` → 201 `{ review }`; 400 bad rating / comment > 1000 / bad id; 403 not the order's customer; 400 `{message:'Only completed orders can be reviewed'}`; 409 second review. `customerName` = first word of `fullName || username` + space + first letter of last word + `.` (single word → just that word).
- Produces: `GET /api/reviews/mine` (auth) → `[{ _id, orderId, rating, comment, createdAt }]`.
- Produces: `GET /api/caterers/:id/reviews?page=N` (public) → `{ reviews: [{ _id, rating, comment, customerName, createdAt }], page, totalPages, total }`, 10 per page, newest first; page < 1 or non-numeric → 1.

- [ ] **Step 1: Write failing tests** in `reviews.test.mjs`. Setup: customer requests a quotation on the seeded provider's package, provider quotes 500, customer accepts, customer creates a `manual_transfer` order.
  - `review before completion` → 400.
  - provider `PUT /orders/:id/status {status:'completed'}`; `rating 0` → 400; `rating 6` → 400; `rating 4.5` → 400; comment of 1001 chars → 400.
  - `other customer` (registered in test) → 403.
  - `valid review` `{rating:5, comment:'<script>x</script> Sedap!'}` → 201; stored `comment` equals the input exactly.
  - `second review` → 409.
  - `public list` contains it with `customerName` and no `userId`/email; `GET /caterers/:providerId` now has `reviewCount >= 1` and `rating` between 1 and 5.
  - `mine` includes the `orderId`.
- [ ] **Step 2: Run** — `npm test`. Expected: FAIL.
- [ ] **Step 3: Implement** model, routes (reuse `sendError`, `validateObjectId`, `authenticate`).
- [ ] **Step 4: Run** — restart backend, `npm test`. Expected: all PASS (Task 1 tests still pass).
- [ ] **Step 5: Commit** — `git commit -m "Add customer reviews for completed orders"`.

---

### Task 3: Hide unapproved caterers' packages; protect bank details

**Files:**
- Modify: `backend/routes/menu.js`, `backend/routes/provider.js`
- Create: `backend/tests/packages.test.mjs`

**Interfaces:**
- Produces: `GET /api/menu/packages[?providerId]` returns only packages whose provider is approved and `isActive !== false`; response shape unchanged (provider populated with `businessName email` plus `logo`).
- Produces: `GET /api/menu/packages/:id` → package with `providerId` populated `{ _id, businessName, logo }` and `foods: FoodItem[]` (available foods whose `packageIds` include it); 404 if its provider is hidden.
- Produces: `GET /api/provider/public/:providerId` requires `authenticate` (401 without token).

- [ ] **Step 1: Failing tests**: create a package as a newly approved provider, then deactivate that provider (`PUT /admin/users/:id/toggle-status`) → package absent from `/menu/packages` and `/menu/packages/:id` → 404; seeded package detail has `foods` array and `providerId.businessName`; `/provider/public/<id>` without token → 401, with customer token → 200.
- [ ] **Step 2: Run** — FAIL.
- [ ] **Step 3: Implement** (look up visible provider ids once, filter `providerId: {$in: ids}`).
- [ ] **Step 4: Run** — PASS; also run the provider pages' existing flows by re-running `npm test` (all files).
- [ ] **Step 5: Commit** — `git commit -m "Only expose packages of approved caterers; require login for bank details"`.

---

### Task 4: Demo data in the seed

**Files:**
- Create: `backend/seed/demoData.js`
- Modify: `backend/seed.js`, `README.md` (demo data section)

**Interfaces:**
- Produces: `demoData.js` exports `DEMO_CATERERS` (5 entries) — each `{ user: {username, email: '<slug>@demo.caterflow.local', password: 'demo12345', fullName, businessName, phone, address, aboutUs, logo, banner, gallery: string[], operatingDays, operatingHours}, packages: [{name, description, price, minPax, maxPax, category, image, isLumpSumPackage?, discountEnabled?, discountMinPax?, discountedPrice?, waitersAvailable?, waiterQuantity?, waiterFee?, venueAvailable?, venueFee?}], foods: [{name, category, image}], reviews: [{rating, comment}] }` — and `DEMO_CUSTOMERS` (4 customers, password `demo12345`).
- Cuisines: Malay kenduri (Shah Alam, Selangor), Chinese banquet (Petaling Jaya, Selangor), Indian (Klang, Selangor), healthy corporate (Kuala Lumpur, Wilayah Persekutuan), fusion (Johor Bahru, Johor). 2–3 packages each, 3–8 reviews each, ratings mixed (not all 5). Images are `https://images.unsplash.com/...?w=800&q=70` URLs.
- `seed.js` additionally clears `Quotation`, `Order`, `Review`, `Counter`; keeps the three existing accounts and the existing provider's package; creates demo caterers (approved, active), packages, foods (linked via `packageIds`), and for every demo review a completed + paid `Order` (`paymentMethod 'manual_transfer'`, event date in the past) by a demo customer plus the `Review`. Prints `"Demo data for local use: 5 caterers, N packages, N reviews"`.

- [ ] **Step 1: Run** `npm run seed`, then (backend running) `npm test`. Expected: tests still pass.
- [ ] **Step 2: Verify** `GET /api/caterers` returns 6 caterers; ≥ 5 have `rating !== null`; `GET /api/caterers/stats` → `reviews >= 15`, `completedOrders >= 15`.
- [ ] **Step 3: Commit** — `git commit -m "Seed demo caterers, packages and reviews for local use"`.

---

### Task 5: Frontend test setup + pure utilities

**Files:**
- Modify: `package.json` (devDependency `vitest@^3.2.0`, script `"test": "vitest run"`)
- Create: `src/utils/format.js`, `src/utils/pricing.js`, `src/utils/redirect.js`, `src/utils/caterers.js`, `src/utils/quoteDraft.js`, and `src/utils/__tests__/{format,pricing,redirect,caterers,quoteDraft}.test.js`

**Interfaces:**
- Produces `format.js`: `formatRM(value) -> string` (`1234` → `'RM 1,234.00'`; `null`/`undefined`/`NaN` → `'—'`); `formatDate(value) -> string` (`'2027-09-20'` → `'20 Sep 2027'`; invalid → `'—'`); `initials(name) -> string` (`'Dapur Mak Long'` → `'DM'`, `'rasa'` → `'R'`, `''` → `'?'`).
- Produces `pricing.js`: `isLumpSumPackage(pkg) -> boolean` (same rules as today's `Menu.vue` method, copied verbatim); `estimateQuote(pkg, { guests, wantsWaiters, wantsVenue }) -> { packageSubtotal, waiterTotal, venueTotal, total, discountApplied }` — same formula as `Menu.vue` `activePriceTotal` / `waiterAddonTotal` / `venueAddonTotal`:
  - lump sum: `guests <= minPax` → `price`; else `price + (guests - minPax) * discountedPrice`.
  - tiered (`discountEnabled && discountMinPax > 0 && guests >= discountMinPax`): `(discountMinPax - 1) * price + (guests - (discountMinPax - 1)) * discountedPrice`.
  - otherwise `guests * price`. Waiters: `waiterQuantity * waiterFee` when `waitersAvailable && wantsWaiters`; venue: `venueFee` when `venueAvailable && wantsVenue`.
  - `paxLimitError(pkg, guests) -> string|null`: `'This package requires at least N guests.'` (non-lump-sum, below `minPax`), `'This package serves at most N guests.'` (above `maxPax` when set), `'Please enter number of guests.'` (not a whole number ≥ 1).
- Produces `redirect.js`: `safeRedirect(value, fallback = '/') -> string` — accepts only strings starting with a single `/`, not `//`, no `\`, no `://`.
- Produces `caterers.js`: `filterCaterers(list, { location, guests, maxPrice, minRating }) -> list` (location: case-insensitive substring of `area` or `businessName`; guests: within `paxRange` where null bounds are open; maxPrice: `minPricePerPax !== null && <= maxPrice`; minRating: `rating !== null && >= minRating`; empty filters are ignored); `sortCaterers(list, sort) -> new list` for `'rating'` (rating desc, nulls last, then reviewCount desc), `'price'` (minPricePerPax asc, nulls last), `'newest'` (createdAt desc).
- Produces `quoteDraft.js`: `saveQuoteDraft(packageId, draft, storage = sessionStorage)`, `loadQuoteDraft(packageId, storage = sessionStorage) -> object|null`, `clearQuoteDraft(packageId, storage = sessionStorage)`; key `caterflow.quoteDraft.<packageId>`; every call wrapped in try/catch.

- [ ] **Step 1: Write failing tests** with these cases:
  - `formatRM(1234)` `'RM 1,234.00'`, `formatRM(0)` `'RM 0.00'`, `formatRM(null)` `'—'`; `formatDate('2027-09-20')` `'20 Sep 2027'`; `initials` cases above.
  - `estimateQuote({price:20,minPax:50,maxPax:500}, {guests:100})` → `total 2000`, `discountApplied false`.
  - tiered `{price:20, discountEnabled:true, discountMinPax:350, discountedPrice:18}` guests 400 → `349*20 + 51*18 = 7898`, `discountApplied true`; guests 300 → `6000`.
  - lump sum `{isLumpSumPackage:true, price:3000, minPax:100, discountedPrice:25}` guests 80 → `3000`; guests 120 → `3500`.
  - waiters `{waitersAvailable:true, waiterQuantity:4, waiterFee:80}` + `wantsWaiters` → `waiterTotal 320`; `venueAvailable, venueFee 500` + `wantsVenue` → `venueTotal 500`, added to `total`.
  - `paxLimitError({minPax:50,maxPax:200}, 30)` → `'This package requires at least 50 guests.'`; `, 250)` → `'This package serves at most 200 guests.'`; `, 1.5)` → `'Please enter number of guests.'`; lump sum with 30 guests and `minPax 100` → `null`.
  - `safeRedirect('/packages/abc?x=1')` → same; `'//evil.com'`, `'https://evil.com'`, `'/\\evil.com'`, `'packages'`, `undefined` → `'/'`.
  - `filterCaterers` / `sortCaterers` with a 3-item fixture covering null rating and null price.
  - `quoteDraft`: round-trip with a Map-backed fake storage; `loadQuoteDraft` with stored `'{bad json'` → `null`; with a storage whose `getItem` throws → `null`; `saveQuoteDraft` with a throwing `setItem` does not throw.
- [ ] **Step 2: Run** `npx vitest run` — FAIL (modules missing).
- [ ] **Step 3: Implement** the five modules.
- [ ] **Step 4: Run** `npx vitest run` — PASS.
- [ ] **Step 5: Commit** — `git commit -m "Add storefront utilities with unit tests"`.

---

### Task 6: Design system (tokens + UI components + toasts)

**Files:**
- Create: `src/styles/tokens.css`, `src/styles/base.css`, `src/components/ui/*.vue` (13 listed in File Structure), `src/stores/toast.js`
- Modify: `index.html` (Google Fonts link for Plus Jakarta Sans), `src/main.js` (import `tokens.css`; `base.css` styles only `.cf-*` classes so legacy pages are unaffected)

**Interfaces:**
- Produces CSS variables (exact names): `--cf-green-600 #16a34a`, `--cf-green-700 #15803d`, `--cf-green-100 #dcfce7`, `--cf-green-50 #ecfdf3`, `--cf-ink #0f172a`, `--cf-text #475569`, `--cf-muted #64748b`, `--cf-border #e2e8f0`, `--cf-border-soft #eef2f6`, `--cf-amber #f59e0b`, `--cf-danger #dc2626`, `--cf-warning #d97706`, `--cf-info #2563eb`, `--cf-surface #f8fafc`, `--cf-radius-sm 8px`, `--cf-radius 12px`, `--cf-radius-lg 16px`, `--cf-shadow-sm/-md/-lg`, `--cf-font 'Plus Jakarta Sans', system-ui, sans-serif`, `--cf-max 1200px`.
- Produces components (props → emits):
  - `UiButton` `{ variant: 'primary'|'secondary'|'ghost'|'danger' = 'primary', size: 'sm'|'md'|'lg' = 'md', loading: bool, block: bool, to?: string (renders RouterLink), type = 'button' }` → native click.
  - `UiInput` / `UiTextarea` / `UiSelect` `{ modelValue, label, hint?, error?, id?, ...attrs }` → `update:modelValue`; label tied to the control by id; error shown below with `role="alert"`.
  - `UiCard` (slot, `padding` bool), `UiBadge { tone: 'green'|'amber'|'red'|'blue'|'gray' }`.
  - `UiModal { open: bool, title: string, width = '520px' }` → `close`; Esc and backdrop click close; focus moves into the modal and returns on close.
  - `UiRating { value: number|null, count?: number, input: bool = false, modelValue? }` → `update:modelValue`; display mode shows `★ 4.8 (210)` or `New` when value is null; input mode is five buttons with `aria-label="N stars"`.
  - `UiEmptyState { icon, title, message }` + action slot; `UiSkeleton { height, width, radius }`.
  - `UiAvatar { src?, name, size = 48, shape: 'circle'|'rounded' }` — shows `initials(name)` on a colour derived from the name when `src` is empty or fails to load.
  - `UiIcon { name, size = 20 }` — set: search, map-pin, calendar, users, star, check, shield, clock, chat, menu, x, chevron-right, chevron-down, heart, receipt, file-text, log-out, user, plus, minus.
  - `toast` store: `useToastStore().show(message, tone = 'success', ms = 3500)`; `UiToast` renders the stack (aria-live polite).
- [ ] **Step 1: Build** the files.
- [ ] **Step 2: Verify** — add a temporary route `/__ui` (removed before commit) showing every component and state; open it in the browser at 1280px and 375px: no console errors, focus ring visible on Tab, modal traps focus and closes on Esc, broken `UiAvatar src` shows initials. Provider dashboard still renders as before.
- [ ] **Step 3: Commit** — remove `/__ui`, `npx vite build` passes, `git commit -m "Add CaterFlow design tokens and UI components"`.

---

### Task 7: Customer layout, routing and API client

**Files:**
- Create: `src/layouts/CustomerLayout.vue`, `src/components/storefront/{TopBar,SiteFooter,BottomTabs}.vue`
- Modify: `src/router/index.js`, `src/services/api.js`, `src/stores/auth.js` (only if `login()` needs to return the user for redirects), `src/components/Navbar.vue` (logout → `/`)
- Delete: `src/views/Cart.vue`, `src/views/Checkout.vue`, `src/views/Dashboard.vue`, `src/stores/cart.js` (remove the `useCartStore` import and `cartCount` computed from `Navbar.vue`)

**Interfaces:**
- Consumes: `safeRedirect` (Task 5), UI components (Task 6).
- Produces in `api.js`: `catererAPI = { list: () => GET /caterers, stats: () => GET /caterers/stats, get: id => GET /caterers/:id, reviews: (id, page=1) => GET /caterers/:id/reviews?page= }`, `reviewAPI = { create: data => POST /reviews, mine: () => GET /reviews/mine }`, `menuAPI.getPackageById` unchanged (now returns `foods`).
- Produces routes. Top-level (no layout): `/login` (Login, public), `/register`, `/forgot-password`, `/reset-password` (public). Customer layout parent `{ path: '/', component: CustomerLayout, children: [...] }`:
  - `''` name `Landing` (public), `caterers` `CatererList` (public), `caterers/:id` `CatererProfile` (public), `packages/:id` `PackagePage` (public), `quotations`, `orders`, `payment`, `payment/success/:orderId`, `chat` (meta `{ requiresAuth: true, role: 'customer' }`).
  - Redirects: `/home` → `/`; `/menu` → `/caterers/:providerId` when `query.providerId` is set, else `/caterers`; `/cart`, `/checkout` → `/caterers`; catch-all → `/`.
  - Provider/admin routes unchanged.
- Guard rules: protected + not signed in → `{ path: '/login', query: { redirect: to.fullPath } }`; role mismatch → provider `/provider/dashboard`, admin `/superadmin/dashboard`, customer `/`; deactivated or unapproved provider → logout → `/login`. Public routes always allowed.
- `TopBar`: logo → `/`; links Caterers (`/caterers`), How it works (`/#how-it-works`); signed out: Sign in (`/login`), Join (`/register`); customer: account menu (My Quotations with pending count, My Orders, Messages with unread count, Sign out); provider/admin: "Dashboard" button to their dashboard. Sticky, white, bottom border. Under 768px: logo + menu icon only.
- `BottomTabs` (under 768px, customers and guests): Home, Caterers, Quotes, Orders, Chat; guests tapping Quotes/Orders/Chat go through the guard to login.
- `SiteFooter`: brand line, links (Caterers, How it works, Become a caterer → `/register?role=cateringProvider`, Sign in), "© 2027 CaterFlow · Demo project".
- Chat polling (`chatStore.startPolling`) and quotation loading move from `Navbar` into `CustomerLayout` for customers.
- [ ] **Step 1: Implement**; temporarily point the new child routes at a placeholder component until Tasks 8–11 land.
- [ ] **Step 2: Verify in browser**: guest at `/quotations` lands on `/login?redirect=%2Fquotations`; `/home` → `/`; `/menu?providerId=X` → `/caterers/X`; `/cart` → `/caterers`; provider login still reaches `/provider/dashboard` and the provider sidebar works; top bar and bottom tabs render at 1280px and 375px with no horizontal scroll.
- [ ] **Step 3: Commit** — `npx vite build`, `git commit -m "Add customer layout and public storefront routing"`.

---

### Task 8: Landing page

**Files:**
- Create: `src/views/storefront/LandingPage.vue`, `src/components/storefront/{SearchBar,CatererCard,PackageCard}.vue`

**Interfaces:**
- Consumes: `catererAPI.list/stats`, `menuAPI.getPackages`, `formatRM`, `sortCaterers`, UI components.
- Produces: `SearchBar { initial: { location, date, guests } , variant: 'hero'|'compact' }` → emits `search({ location, date, guests })`; date input `min` = today; navigates to `/caterers?location=&date=&guests=` (empty values omitted).
- Produces: `CatererCard { caterer: CatererSummary }` → RouterLink to `/caterers/:id`; shows banner (UiAvatar fallback), logo, name, `UiRating`, area, `from RM x / pax` or "Packages coming soon", package count.
- Produces: `PackageCard { pkg }` → link to `/packages/:id`; image, name, caterer name, price (`/ pax` unless lump sum), pax range.
- Sections in order: hero (headline "Book the perfect caterer, without the hassle", subline with live caterer count from stats, `SearchBar` hero, trust row: Verified caterers · Quote within 24h · Secure FPX / card), Top-rated caterers (6, `sortCaterers(list,'rating')`), How it works (`id="how-it-works"`: 1 Search & compare, 2 Request a free quote, 3 Accept & pay securely), Popular packages (6 newest), stats strip (caterers, packages, completed events, reviews), Become-a-caterer banner, then footer from layout. Skeletons while loading; error state with Retry.
- [ ] **Step 1: Implement.**
- [ ] **Step 2: Verify in browser** (signed out) at 1280 and 375: data shows from the seed (6 caterers with ratings), search navigates with correct query, "How it works" link scrolls, no console errors, no horizontal scroll.
- [ ] **Step 3: Commit** — `git commit -m "Add storefront landing page"`.

---

### Task 9: Caterer list page

**Files:**
- Create: `src/views/storefront/CatererListPage.vue`

**Interfaces:**
- Consumes: `catererAPI.list`, `filterCaterers`, `sortCaterers`, `CatererCard`, `SearchBar` (compact).
- Filters (left column ≥1024px, a "Filters" modal below): location text, guests, max price per pax (RM 15 / 25 / 40 / any), minimum rating (4.5+, 4+, any); sort select (Top rated default, Lowest price, Newest). All filter values read from and written to the URL query (`location`, `guests`, `maxPrice`, `minRating`, `sort`, and `date` passed through untouched). Header "N caterers" (+ "in <location>"). Empty state "No caterers match your filters" with "Clear filters".
- [ ] **Step 1: Implement.**
- [ ] **Step 2: Verify**: `/caterers?location=selangor` shows only Selangor caterers; `guests=1000` narrows correctly; sort by price orders ascending with "coming soon" last; reload keeps filters; a caterer with a broken banner URL (edit one in the DB or devtools) shows the initials placeholder; 375px works.
- [ ] **Step 3: Commit** — `git commit -m "Add caterer list with filters and sorting"`.

---

### Task 10: Caterer profile page + reviews list

**Files:**
- Create: `src/views/storefront/CatererProfilePage.vue`, `src/components/storefront/ReviewList.vue`

**Interfaces:**
- Consumes: `catererAPI.get/reviews`, `PackageCard`, `UiRating`, `formatDate`.
- Produces: `ReviewList { catererId }` — loads page 1, "Load more" until `page === totalPages`; each review: `UiRating` (stars), `customerName`, `formatDate(createdAt)`, comment as plain text (preserve line breaks with CSS `white-space: pre-line`); empty state "No reviews yet".
- Page: banner (fallback gradient + initials), logo, name, rating + count (anchor to reviews), area, "Message caterer" (guest → `/login?redirect=`; customer → `/chat?userId=<id>&userName=<businessName>&userRole=cateringProvider`), About, Opening hours (operating days with open–close), Gallery grid (hidden when empty), Packages grid, Reviews. 404 → `UiEmptyState` "Caterer not found" with link to `/caterers`.
- [ ] **Step 1: Implement.**
- [ ] **Step 2: Verify**: seeded caterer shows packages and paginated reviews; review text containing `<b>` renders literally; unknown id shows the not-found state; Message caterer opens the chat with that caterer.
- [ ] **Step 3: Commit** — `git commit -m "Add caterer profile page with reviews"`.

---

### Task 11: Package page + quote request

**Files:**
- Create: `src/views/storefront/PackagePage.vue`
- Delete: `src/views/Menu.vue`, `src/views/Home.vue` (Task 7 already removed their routes)

**Interfaces:**
- Consumes: `menuAPI.getPackageById` (with `foods`), `estimateQuote`, `paxLimitError`, `isLumpSumPackage`, `formatRM`, `saveQuoteDraft/loadQuoteDraft/clearQuoteDraft`, `quotationsStore.submitQuotation`, `useToastStore`.
- Left column: image, caterer link, name, price line, pax range, discount rule text, what's included (dish limits; defaults main 8, side 5, drink 3, dessert 3 as in `Menu.vue`), add-ons, food choice groups (rice, main, side, drink, dessert) with the same per-category limits and selection behaviour as `Menu.vue`, venue options when `venues` exist.
- Sticky right panel (below content under 1024px): date (min today), time, location, guests (+/− 10 buttons), waiters/venue toggles, remarks, live estimate breakdown (package subtotal, waiters, venue, total) via `estimateQuote`, **Request quote** button; inline errors from `paxLimitError` and required-field checks.
- Pre-fill: query `date`, `location`, `guests` (from search) else the draft, else defaults (guests = `minPax || 1`, time `12:00`).
- Guest clicks Request quote → `saveQuoteDraft(id, form)` → `router.push({ path: '/login', query: { redirect: '/packages/<id>' } })`. On load, `loadQuoteDraft` restores the form. On successful submit → `clearQuoteDraft`, toast "Quote request sent — the caterer usually replies within 24 hours", navigate to `/quotations`.
- Submitted payload identical to today's `Menu.vue` `requestQuotation` (same fields and the same `additionalRequests` summary text), with `eventDate`, `eventTime`, `location` from the form.
- [ ] **Step 1: Implement.**
- [ ] **Step 2: Verify**: signed out, fill the form → Request quote → login as customer → back on the package with the form restored → submit → toast → `/quotations` lists it with the right date/location; guests above `maxPax` shows the inline error and blocks submit; estimate matches the same inputs on the provider's quote view.
- [ ] **Step 3: Commit** — `git commit -m "Add package page with quote request and login hand-off"`.

---

### Task 12: Auth pages

**Files:**
- Modify: `src/views/Login.vue`, `src/views/Register.vue`, `src/views/ForgotPassword.vue`, `src/views/ResetPassword.vue`

**Interfaces:**
- Consumes: `safeRedirect`, UI components, auth store (unchanged API).
- Split screen ≥1024px: form left (logo → `/`, heading, form, links), photo right (`src/assets/login_pic.png` or an Unsplash URL with fallback colour); photo hidden below 1024px.
- Login: after success, customer → `safeRedirect(route.query.redirect)`; provider/admin → dashboards (same as today). Server messages (maintenance 503, deactivated 403, pending/rejected provider) shown in an inline alert, not `alert()`.
- Register: customer/provider toggle preselected from `?role=cateringProvider`; provider fields and document uploads keep current behaviour and validation; after customer registration, honour `redirect` the same way.
- Forgot/Reset: same layout; logic unchanged.
- [ ] **Step 1: Implement.**
- [ ] **Step 2: Verify**: `/login?redirect=//evil.com` → after login lands on `/`; provider login → provider dashboard; wrong password shows inline error; register as customer works; register as provider with a PDF document works; maintenance mode message shows inline.
- [ ] **Step 3: Commit** — `git commit -m "Restyle sign-in, registration and password pages"`.

---

### Task 13: My Quotations and My Orders (+ write a review)

**Files:**
- Modify: `src/views/Quotations.vue`, `src/views/Orders.vue`
- Create: `src/components/storefront/ReviewForm.vue`

**Interfaces:**
- Consumes: existing stores/actions (unchanged), `reviewAPI.create/mine`, `UiModal`, `UiRating` (input), `formatRM`, `formatDate`, toast store.
- Produces: `ReviewForm { order }` → emits `submitted(review)`; rating required (1–5), comment optional with live counter `/1000`; server errors shown inline.
- Quotations: page header, status tabs (All, Awaiting quote = pending/reviewed, Quoted = quoted/quotedEdited, Accepted, Rejected) with counts, cards (caterer, package, event date, guests, status badge, quoted total), details in `UiModal` (existing details incl. PDF link), Accept / Reject (confirmation via `UiModal`, not `confirm()`), "Pay now" for accepted quotations → existing payment route. Remove `<Navbar />`.
- Orders: tabs (Active, Completed, Cancelled), cards (order number, caterer, date, total, status + payment badges with the friendly labels), details modal, cancel (modal confirmation) as today; completed orders show **Write a review** (opens `ReviewForm`) or "Reviewed" with the stars, using `reviewAPI.mine()` to know which. Remove `<Navbar />`.
- [ ] **Step 1: Implement.**
- [ ] **Step 2: Verify**: as the seeded customer create an order end to end, provider marks it completed, the customer writes a 4-star review → card shows "Reviewed ★4", the caterer page shows the review and updated rating; second attempt is not offered; accept/reject/cancel use modals; 375px works.
- [ ] **Step 3: Commit** — `git commit -m "Restyle quotations and orders; add review writing"`.

---

### Task 14: Payment, payment success, chat, AI widget

**Files:**
- Modify: `src/views/Payment.vue`, `src/views/PaymentSuccess.vue`, `src/views/Chat.vue`, `src/components/AIChatWidget.vue`

**Interfaces:**
- Payment logic, Stripe calls and API usage unchanged. Layout: order summary card (package, caterer, date, guests, quoted amount, 5% service fee, RM 50 delivery, total), payment method cards (Card, FPX, GrabPay, Bank transfer) with trust row (Secure payment · Powered by Stripe), errors inline instead of `alert()`.
- PaymentSuccess: success/pending states with order number and buttons "View my orders" / "Back to home".
- Chat: `Chat.vue` is also used by `CateringProviderChat.vue`; render `<Navbar />` only when the signed-in user is not a customer, and use the green tokens for bubbles/buttons for everyone. Customer chat fills the layout's content area (full height minus top bar; full screen on mobile above the bottom tabs).
- AI widget: green tokens, sits above the bottom tabs on mobile, hidden on `/login`, `/register`, `/forgot-password`, `/reset-password`.
- [ ] **Step 1: Implement.**
- [ ] **Step 2: Verify**: bank-transfer payment of an accepted quotation completes and shows success; card option still loads Stripe Elements (with valid test keys; otherwise the existing error shows inline); provider chat page still works with the sidebar; customer chat works at 375px.
- [ ] **Step 3: Commit** — `git commit -m "Restyle payment, chat and assistant for the storefront"`.

---

### Task 15: Whole-site verification and docs

**Files:**
- Modify: `README.md` (new routes, `npm test` in both folders, demo accounts, demo-data note), `.claude/launch.json` (only if paths changed)

- [ ] **Step 1: Run** `npm run seed`, restart backend, `npm test` in `backend/` and `npx vitest run` in the root. Expected: all PASS.
- [ ] **Step 2: Crawl** every public and customer route (signed out and as customer) at 1280px and 375px collecting console errors, Vue warnings and `document.documentElement.scrollWidth > innerWidth`. Expected: none.
- [ ] **Step 3: Regression crawl** of all provider and super-admin routes. Expected: they load with no errors and look as before.
- [ ] **Step 4: Search** customer files for `alert(`, `confirm(`, `v-html` (except the escaped AI widget formatter). Expected: none.
- [ ] **Step 5: Run** `npx vite build`. Expected: success.
- [ ] **Step 6: Reset** the DB with `npm run seed` so the user starts clean; commit README: `git commit -m "Document storefront, tests and demo data"`.
