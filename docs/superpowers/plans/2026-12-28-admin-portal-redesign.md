# Admin Portal Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give the super-admin area the CaterFlow portal design, a platform activity view and a caterers directory, and stop backend tests leaving fake accounts in the dev database.

**Architecture:** Three read-only admin endpoints (`/admin/activity`, `/admin/caterers`, extended `/admin/statistics`) aggregate in MongoDB. `PortalSidebar` becomes a shared, prop-driven sidebar used by `ProviderLayout` and a new `AdminLayout`; `/superadmin/*` becomes nested routes under that layout. An `adminWork` Pinia store holds the statistics and drives the sidebar badges with polling, like `providerWork`.

**Tech Stack:** Vue 3 (Options API), Pinia, vue-router 4, Vite 7, Vitest 3; Express + Mongoose; `node --test` API tests against the running backend.

**Spec:** `docs/superpowers/specs/2026-12-28-admin-portal-redesign-design.md`

## Global Constraints

- Same design system as the storefront and provider portal: `src/styles/tokens.css`, `src/styles/portal.css` (`pp-*` classes), UI kit in `src/components/ui`. No new libraries; charts are CSS bars.
- No `alert()` / `confirm()` in admin pages: toasts (`useToastStore`), `useConfirmStore` dialog, inline errors.
- Every data-loading page has a loading skeleton, an empty state and an error state with Retry.
- New endpoints are super-admin only (`authenticate, isSuperAdmin`), read-only, and never return `password`, `resetPasswordTokenHash`, `resetPasswordExpiresAt`, `bankAccount`, or customer phone/email.
- "Paid" means `paymentStatus: 'paid'`; unpaid and cancelled orders never count toward value.
- Existing URLs keep working: `/superadmin/provider-approval` → `/superadmin/applications`, `/superadmin/user-management` → `/superadmin/users`.
- Phones (≤1023px) use the drawer; pages must not scroll sideways at 375px.
- Commits end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Never push.
- Backend API tests need the backend running (`npm start` in `backend/`); run them with `cd backend && npm test`.

## Review Focus

1. **A caterer with no orders or reviews** appears in the Caterers directory and top-caterer math with 0 / RM 0.00 / "No ratings yet", never NaN or a missing row. (Task 4 test `caterer with no orders shows zeros`.)
2. **A month with no paid orders** still appears in `monthly` as 0 so the chart has 6 bars in order. (Task 3 test `monthly always has six months, oldest first`.)
3. **An unknown `range` value** (`?range=7y`, missing) is rejected with 400 or defaulted — chosen: missing → `30d`, unknown → 400. (Task 3 test `range is validated`.)
4. **Rejecting with a blank or whitespace-only reason** is blocked inline before any request. (Task 6 test `rejectionReasonError`.)
5. **Polling while the admin signs out or the session expires** stops and doesn't show the previous admin's counts. (Task 7 test `reset stops polling and clears stats`.)

---

### Task 1: Backend tests clean up after themselves

**Files:**
- Modify: `backend/tests/helpers.mjs`
- Modify: `backend/tests/caterers.test.mjs`, `backend/tests/packages.test.mjs`, `backend/tests/reviews.test.mjs`
- Create: `backend/tests/cleanup.test.mjs`

**Interfaces:**
- Produces: `export async function cleanupTestData(): Promise<{ users: number }>` in `helpers.mjs`. Connects with mongoose using `MONGODB_URI` from `backend/.env` (load with `dotenv.config({ path: <backend>/.env })`, default `mongodb://127.0.0.1:27017/catering_management`), finds users whose email matches `/@test\.local$/i`, deletes their packages, food items, orders, quotations, reviews and messages (by `providerId` / `userId` / sender or receiver), then the users; disconnects; returns the user count deleted. Never logs the URI.
- Every API test file adds `after(cleanupTestData)`.

- [ ] **Step 1: Write the failing test** `backend/tests/cleanup.test.mjs`: `test('cleanupTestData removes test accounts and their data')` — create an approved provider with `createProvider(admin)`, create a package with its token, call `cleanupTestData()`, assert the return has `users >= 1`, then `GET /admin/users` as admin contains no email ending `@test.local`, and `GET /caterers/<id>` returns 404.
- [ ] **Step 2: Run** `cd backend && node --test tests/cleanup.test.mjs` — Expected: FAIL, `cleanupTestData` is not exported.
- [ ] **Step 3: Implement `cleanupTestData`** in `helpers.mjs` and add `after(cleanupTestData)` to the four test files.
- [ ] **Step 4: Run** `cd backend && npm test` — Expected: all pass (19 + 1), and afterwards `GET /admin/users` lists no `@test.local` accounts (check once with a one-off `node -e` fetch or the Users page).
- [ ] **Step 5: Commit** `git commit -m "Backend tests delete the accounts they create"`

### Task 2: Statistics endpoint reports change requests and this month's paid value

**Files:**
- Modify: `backend/routes/admin.js`
- Create: `backend/tests/admin.test.mjs`

**Interfaces:**
- Produces: `GET /api/admin/statistics` adds `pendingChangeRequests: number` (approved caterers with any `*Pending` flag from `PENDING_CHANGE_FIELDS`) and `paidValueThisMonth: number` (sum of `totalAmount` for paid orders with `createdAt` ≥ the 1st of the current month, server local time). Existing fields unchanged.
- Move `PENDING_CHANGE_FIELDS` above the statistics route so both use it.

- [ ] **Step 1: Write failing tests** in `admin.test.mjs` (with `after(cleanupTestData)`):
  - `statistics counts pending change requests` — approved test provider submits a business-name change (`PUT /provider/profile/branding { businessName: 'Renamed <uniq>' }`, which sets `businessNamePending`), then `pendingChangeRequests` is at least 1 more than before.
  - `statistics paid value this month counts paid orders only` — test provider + package, seed customer places an order, value before vs after marking it paid via `PUT /orders/:id/payment {paymentStatus:'paid'}`: rises by exactly the order's `totalAmount`; an unpaid order changes nothing.
  - `statistics is super-admin only` — customer token → 403.
- [ ] **Step 2: Run** `node --test tests/admin.test.mjs` — Expected: FAIL on the two new fields (undefined).
- [ ] **Step 3: Implement** the two fields with `countDocuments` (`$or` over the flags) and an `aggregate` `$match`/`$group`.
- [ ] **Step 4: Run** `node --test tests/admin.test.mjs` — Expected: PASS.
- [ ] **Step 5: Commit** `git commit -m "Admin statistics: change requests and paid value this month"`

### Task 3: Platform activity endpoint

**Files:**
- Modify: `backend/routes/admin.js`
- Test: `backend/tests/admin.test.mjs`

**Interfaces:**
- Produces: `GET /api/admin/activity?range=30d|90d|12m` (missing → `30d`, anything else → `400 { message: 'range must be 30d, 90d or 12m' }`). Response:
  ```
  { range, since: ISODate,
    totals: { paidValue, paidOrders, orders, averageOrder, quotations, reviews, averageRating },   // within range; averageOrder/averageRating 0 when none, rating rounded to 1 decimal
    monthly: [{ month: 'YYYY-MM', paidValue, paidOrders }] × 6, oldest first, current month last, empty months 0,
    byStatus: [{ status, count }] for orders in range, sorted by count desc,
    topCaterers: [{ id, businessName, logo, paidValue, paidOrders }] × ≤5 by paidValue desc (in range),
    recentOrders: [{ id, orderNumber, catererId, businessName, customerName, totalAmount, status, paymentStatus, createdAt }] × ≤8 newest,
    recentReviews: [{ id, catererId, businessName, customerName, rating, comment, createdAt }] × ≤6 newest }
  ```
  `monthly` ignores `range` (always last 6 months). Use `Order.aggregate` / `Review.aggregate` with `$lookup` on users for `businessName`/`logo`.

- [ ] **Step 1: Write failing tests**:
  - `range is validated` — `?range=7y` → 400 with that message; no range → 200 with `range: '30d'`.
  - `monthly always has six months, oldest first` — `monthly.length === 6`, months strictly ascending, last equals current `YYYY-MM`, every entry has numeric `paidValue`.
  - `activity counts a new paid order and ignores unpaid` — capture `totals` before; test provider + package; place two orders; mark one paid; after: `paidOrders` +1, `orders` +2, `paidValue` + paid order's amount; `recentOrders[0..1]` include both with `businessName` set and no `customerEmail`/`customerPhone` keys; `topCaterers` entries have numeric `paidValue`.
  - `activity is super-admin only` — provider token → 403.
- [ ] **Step 2: Run** — Expected: FAIL (404 route).
- [ ] **Step 3: Implement** the route.
- [ ] **Step 4: Run** `node --test tests/admin.test.mjs` — Expected: PASS.
- [ ] **Step 5: Commit** `git commit -m "Admin platform activity endpoint"`

### Task 4: Caterers directory endpoint

**Files:**
- Modify: `backend/routes/admin.js`
- Test: `backend/tests/admin.test.mjs`

**Interfaces:**
- Produces: `GET /api/admin/caterers` → array of approved caterers, newest first: `{ id, businessName, fullName, email, logo, address, isActive, createdAt, orders, paidOrders, paidValue, rating, reviewCount }`. `rating` is the average rounded to 1 decimal, `null` when no reviews. Counts are all-time.

- [ ] **Step 1: Write failing tests**:
  - `caterer with no orders shows zeros` — fresh approved test provider appears with `orders: 0, paidValue: 0, reviewCount: 0, rating: null`, `isActive: true`.
  - `caterers excludes pending and private fields` — an unapproved test provider is absent; no item has `password`, `bankAccount` or `resetPasswordTokenHash`.
  - `caterers is super-admin only` — customer → 403.
- [ ] **Step 2: Run** — Expected: FAIL (404).
- [ ] **Step 3: Implement** with one `User.find` + `Order.aggregate` and `Review.aggregate` grouped by `providerId`, merged in JS.
- [ ] **Step 4: Run** — Expected: PASS; then `npm test` — all pass.
- [ ] **Step 5: Commit** `git commit -m "Admin caterers directory endpoint"`

### Task 5: Demo history across six months

**Files:**
- Modify: `backend/seed.js`

**Interfaces:**
- Produces: `seedHistory(caterer, packages, customers, index)` creates 4 completed, paid, delivered orders per demo caterer with `createdAt` spread over months 1–5 back (e.g. `(35 + k * 30 + index * 3)` days ago, k = 0..3), no reviews. Called for every demo caterer after its reviews.

- [ ] **Step 1: Implement** `seedHistory` next to `seedLiveWork`, reusing the order fields the review orders use.
- [ ] **Step 2: Run** `cd backend && npm run seed`, restart nothing (the server reads live), sign in as super-admin via `POST /auth/login` and `GET /admin/activity` — Expected: at least 5 of the 6 `monthly` entries have `paidValue > 0`.
- [ ] **Step 3: Run** `npm test` — Expected: all pass.
- [ ] **Step 4: Commit** `git commit -m "Seed six months of paid demo orders"`

### Task 6: Admin helpers

**Files:**
- Create: `src/utils/adminReview.js`, `src/utils/__tests__/adminReview.test.js`
- Create: `src/utils/adminActivity.js`, `src/utils/__tests__/adminActivity.test.js`

**Interfaces:**
- `adminReview.js` exports: `PENDING_CHANGES` (the six entries currently at the top of `SuperAdminProviderApproval.vue`, same keys `field, flag, pending, label, isDocument`), `DOC_LABELS` (from its `viewDocument`), `pendingChangesOf(provider) → [{...change, current, requested}]`, `hasPendingChanges(provider) → boolean`, `applicationStatus(provider) → 'pending'|'approved'|'rejected'` (missing → `'pending'`), `rejectionReasonError(text) → string` (`'Give a reason so the caterer knows what to fix'` when blank/whitespace, else `''`), `providerDocuments(provider) → [{ key, label, src }]` for the document fields that are set.
- `adminActivity.js` exports: `barHeights(monthly) → number[]` (percent of the max `paidValue`, 0 when all are 0, never NaN), `monthLabel('2026-12') → 'Dec'`, `RANGES = [{ value:'30d', label:'Last 30 days' }, { value:'90d', label:'Last 90 days' }, { value:'12m', label:'Last 12 months' }]`, `ratingText(rating) → '4.7' | 'No ratings yet'`.

- [ ] **Step 1: Write failing tests** covering each export: pending changes mapped with current/requested; `hasPendingChanges` false for none; `applicationStatus({})` is `'pending'`; `rejectionReasonError('  ')` returns the message and `'Missing SSM'` returns `''`; `providerDocuments` skips unset docs; `barHeights([{paidValue:0},{paidValue:0}])` → `[0,0]`, `barHeights([{paidValue:50},{paidValue:200}])` → `[25,100]`; `monthLabel('2026-01')` → `'Jan'`; `ratingText(null)` → `'No ratings yet'`.
- [ ] **Step 2: Run** `npx vitest run src/utils/__tests__/adminReview.test.js src/utils/__tests__/adminActivity.test.js` — Expected: FAIL (modules missing).
- [ ] **Step 3: Implement** both modules.
- [ ] **Step 4: Run** — Expected: PASS.
- [ ] **Step 5: Commit** `git commit -m "Admin review and activity helpers"`

### Task 7: adminWork store

**Files:**
- Create: `src/stores/adminWork.js`, `src/stores/__tests__/adminWork.test.js`

**Interfaces:**
- Consumes: `api` from `@/services/api`.
- Produces: `useAdminWorkStore` with state `{ stats: null, loading: false, error: '' }`; getter `badges → { applications: stats?.pendingProviders || 0, changeRequests: stats?.pendingChangeRequests || 0 }`; actions `refresh()` (GET `/admin/statistics`, skip if already loading, sets `error` on failure keeping old stats), `startPolling(intervalMs = 60000)` (module-level timer; skips while `document.hidden`), `stopPolling()`, `reset()` (stop polling, `$reset()`). Mirror `src/stores/providerWork.js` and its tests.

- [ ] **Step 1: Write failing tests** (vi.mock `@/services/api`, fake timers): `refresh loads statistics and badges`, `refresh keeps old stats and sets error on failure`, `polling refreshes on the interval and skips hidden tabs`, `reset stops polling and clears stats`.
- [ ] **Step 2: Run** `npx vitest run src/stores/__tests__/adminWork.test.js` — Expected: FAIL (module missing).
- [ ] **Step 3: Implement** the store.
- [ ] **Step 4: Run** — Expected: PASS.
- [ ] **Step 5: Commit** `git commit -m "adminWork store for admin badges and dashboard"`

### Task 8: Shared portal sidebar

**Files:**
- Modify: `src/components/portal/PortalSidebar.vue`
- Modify: `src/layouts/ProviderLayout.vue`

**Interfaces:**
- `PortalSidebar` props become: `open`, `collapsed`, `groups: Array<{ title, links: [{ to, label, icon, badge? }] }>` (required), `tag: String` (e.g. `'Seller'`), `homeTo: String`, `homeLabel: String` (brand link aria-label), `menuLabel: String` (aside aria-label), `shop: Object|null` (`{ name, logo, link?, linkLabel? }`; avatar + name, optional link). Emits unchanged. The component no longer imports any store.
- `ProviderLayout` builds the current provider groups (moved from the sidebar's `groups` computed, same badges), `shop` from `authStore`/`work.shop`, and passes `tag="Seller"`, `home-to="/provider/dashboard"`.

- [ ] **Step 1: Move** the groups/shop computeds into `ProviderLayout` and make the sidebar prop-driven.
- [ ] **Step 2: Run** `npx vitest run` — Expected: all pass.
- [ ] **Step 3: Verify in the browser** as `maklong@demo.caterflow.local` at 1280px and 375px: same menu, badges, shop card, icon strip and drawer as before.
- [ ] **Step 4: Commit** `git commit -m "Make the portal sidebar shared and prop-driven"`

### Task 9: Admin layout, routes and dashboard

**Files:**
- Create: `src/layouts/AdminLayout.vue`, `src/views/admin/AdminDashboard.vue`
- Modify: `src/router/index.js`
- Delete (end of Task 12): old `src/views/SuperAdmin*.vue`, `src/components/Navbar.vue` if unused

**Interfaces:**
- Consumes: `PortalSidebar` (Task 8), `useAdminWorkStore` (Task 7), `GET /admin/providers/pending`, `GET /admin/logs?limit=50`.
- `AdminLayout` mirrors `ProviderLayout` (top bar, drawer, skip link, collapse preference, toasts, confirm host) with `tag="Admin"`, `home-to="/superadmin/dashboard"`, shop `{ name: 'CaterFlow platform' }`, and groups: **(no title)** Dashboard `grid`, Activity `chart`; **Caterers** Applications `file-text` (badge applications), Change requests `upload` (badge changeRequests), Caterers `store`; **People** Users `users`; **System** Settings `settings`, Sign-in activity `shield` (all existing UiIcon names). Mounted: `work.refresh()` + `startPolling()`; unmount stops; sign out calls `work.reset()`.
- Routes: `/superadmin` (component `AdminLayout`, meta `{ requiresAuth: true, role: 'superadmin' }`) children `dashboard` (AdminDashboard), `activity`, `applications`, `change-requests`, `caterers`, `users`, `settings`, `sign-ins`; `''` → `/superadmin/dashboard`; old `/superadmin/provider-approval` → `/superadmin/applications`, `/superadmin/user-management` → `/superadmin/users`. Route names `AdminDashboard`, `AdminActivity`, `AdminApplications`, `AdminChangeRequests`, `AdminCaterers`, `AdminUsers`, `AdminSettings`, `AdminSignIns`. Until Tasks 10–12 land, unbuilt children point at the existing SuperAdmin views or a placeholder.
- Dashboard: greeting + date; 4 stat cards (customers, live caterers, paid value this month via `formatRM`, items to review = applications + change requests); "Needs your action" list linking to Applications and Change requests (all-caught-up state when both 0); "New applications" (5 newest from `/admin/providers/pending`, link to Applications); "Failed sign-ins" (last 5 failed from `/admin/logs`, link to Sign-in activity). Data comes from `adminWork.stats` plus those two calls.

- [ ] **Step 1: Build** layout, routes and dashboard.
- [ ] **Step 2: Run** `npx vitest run` and `npx vite build` — Expected: pass / built.
- [ ] **Step 3: Verify in the browser** as `superadmin@catering.com` at 1280px and 375px: menu, badges, icon strip, drawer, dashboard numbers match `/admin/statistics`, old URLs redirect, customer/provider can't open `/superadmin/*`.
- [ ] **Step 4: Commit** `git commit -m "Admin layout, nested routes and dashboard"`

### Task 10: Applications and Change requests

**Files:**
- Create: `src/views/admin/AdminApplications.vue`, `src/views/admin/AdminChangeRequests.vue`, `src/components/admin/DocumentViewer.vue`

**Interfaces:**
- Consumes: `adminReview.js` (Task 6), `GET /admin/providers`, `PUT /admin/providers/:id/approve`, `PUT /admin/providers/:id/reject {reason}`, `PUT /admin/providers/:id/pending-changes/(approve|reject) {fields?}`, `assetUrl`, `useConfirmStore`, `useToastStore`, `adminWork.refresh()` after every action.
- `DocumentViewer` props `{ open, title, src }`, emits `close`: `UiModal` showing an image, or an embedded PDF with an "Open in new tab" link when `src` ends in `.pdf`.
- Applications: `UiTabs` Pending / Approved / Rejected with counts (`?tab=`), search by business, contact or email, `pp-table` (business + avatar, contact, applied date, documents count, status badge, row button "Review"). Review dialog: contact, phone, email, address, documents (open in `DocumentViewer`), rejection reason when rejected; footer Approve (confirm dialog: "Approve <name>? They can start selling straight away.") and Reject (reason textarea, inline `rejectionReasonError`). Toast on success, dialog closes, list reloads.
- Change requests: one card per caterer with pending changes: each change shows label, current → requested (documents as "View current" / "View new" buttons), per-field Approve / Reject, plus "Approve all" / "Reject all". Confirm dialog for rejects. Empty state "No change requests".

- [ ] **Step 1: Build** the three files and point the routes at them.
- [ ] **Step 2: Verify in the browser**: approve and reject a fresh application (create one with `POST /auth/register` from the console or a backend test helper; use an `@test.local` email so Task 1 cleanup removes it), blank reason blocked, approve and reject a business-name change from the Mak Long profile page, badges drop after each, 375px layout.
- [ ] **Step 3: Run** `npx vitest run` and `npx vite build`.
- [ ] **Step 4: Commit** `git commit -m "Admin applications and change requests pages"`

### Task 11: Activity and Caterers pages

**Files:**
- Create: `src/views/admin/AdminActivity.vue`, `src/views/admin/AdminCaterers.vue`

**Interfaces:**
- Consumes: `GET /admin/activity?range=`, `GET /admin/caterers`, `PUT /admin/users/:id/toggle-status`, `adminActivity.js` (Task 6), `formatRM`, `formatDate`, `orderStatus`, `paymentStatus`, `UiRating`.
- Activity: range picker from `RANGES` (`?range=`); 4 stat cards (paid value, paid orders, average order, average rating with review count); "Paid value, last 6 months" CSS bar chart using `barHeights` and `monthLabel` with the value on hover/focus and an accessible list; "Orders by status" bars; "Top caterers" list linking to `/caterers/:id`; "Latest orders" table (order no., caterer, customer, amount, status + payment badges, date); "Latest reviews" cards (stars, comment, caterer, customer, date).
- Caterers: search (business, owner, email), sort select (newest, most paid value, most orders, best rated), `pp-table` columns caterer (avatar + name + address), orders, paid value, rating (`ratingText` + count), joined, status badge (Active / Suspended), actions "View shop" (`/caterers/:id`, new tab) and Suspend / Reactivate (confirm dialog, toast, reload).

- [ ] **Step 1: Build** both pages and point the routes at them.
- [ ] **Step 2: Verify in the browser**: activity numbers match the endpoint for each range, chart shows 6 labelled bars, suspend then reactivate a demo caterer, search and sort, 375px with no sideways scroll.
- [ ] **Step 3: Run** `npx vitest run` and `npx vite build`.
- [ ] **Step 4: Commit** `git commit -m "Admin platform activity and caterers pages"`

### Task 12: Users, Settings, Sign-in activity, cleanup

**Files:**
- Create: `src/views/admin/AdminUsers.vue`, `src/views/admin/AdminSettings.vue`, `src/views/admin/AdminSignIns.vue`
- Delete: `src/views/SuperAdminDashboard.vue`, `SuperAdminProviderApproval.vue`, `SuperAdminUserManagement.vue`, `SuperAdminSettings.vue`, and `src/components/Navbar.vue` if nothing else imports it
- Modify: `src/router/index.js`, `README.md`

**Interfaces:**
- Consumes: `GET /admin/users`, `GET /admin/users/:id`, `PUT /admin/users/:id/toggle-status`, `GET/PUT /admin/config`, `GET /health`, `POST /admin/maintenance/cleanup`, `GET /admin/logs?limit=200`.
- Users: role tabs All / Customers / Caterers (`?role=`), search, `pp-table` (name + avatar, email, role badge, status, joined, actions View / Suspend|Reactivate with confirm). Details dialog with profile fields the old page showed.
- Settings: Platform status card (server reachable via `/health`, environment, server time), switches for maintenance mode, customer sign-ups, caterer sign-ups (save on change, toast, revert on failure), Data card: Export CSV (same columns and filename as today) and Clean up (confirm, toast with counts), link to Sign-in activity.
- Sign-in activity: filter tabs All / Failed / Successful, email search, table (time, email, role, result badge, reason, IP), empty and error states.
- README: an "Admin portal" section listing pages and the demo login `superadmin@catering.com` / `superadmin123`.

- [ ] **Step 1: Build** the three pages, point routes, delete the old views (and Navbar if unused), update README.
- [ ] **Step 2: Run** `grep -rn "alert(\|confirm(" src/views/admin src/layouts/AdminLayout.vue` — Expected: no matches. `npx vitest run`, `npx vite build`, `cd backend && npm test` — Expected: all pass.
- [ ] **Step 3: Verify in the browser** every admin page at 1280px and 375px, plus a quick customer and provider regression (sign in, one page each).
- [ ] **Step 4: Commit** `git commit -m "Admin users, settings and sign-in activity pages; remove old admin views"`
