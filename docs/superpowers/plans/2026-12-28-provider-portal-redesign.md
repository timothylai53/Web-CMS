# Provider Portal Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rebuild every `/provider/*` page as a CaterFlow seller portal in the storefront's design, with an action dashboard, row actions in Orders/Quotations, a Reviews page, and no browser pop-ups.

**Architecture:** A nested `/provider` route renders `ProviderLayout` (sidebar + mobile top bar + toast + confirm host). A Pinia store `providerWork` loads the provider's orders and quotations once and feeds the sidebar badges and the dashboard through tested helpers in `src/utils/providerWork.js`. Each existing page keeps its script logic and API calls; its template and styles are rebuilt with the UI kit and shared `.pp-*` portal classes, and every `alert()`/`confirm()` becomes a toast, an inline error, or `useConfirmStore().ask()`.

**Tech Stack:** Vue 3 (Options API), Pinia, vue-router 4, Vite 7, Vitest 3. No backend changes.

**Spec:** `docs/superpowers/specs/2026-12-28-provider-portal-redesign-design.md`

## Global Constraints

- No new libraries. Use `src/styles/tokens.css` tokens and `src/components/ui/*` (UiButton, UiCard, UiBadge, UiModal, UiInput, UiSelect, UiTextarea, UiSkeleton, UiEmptyState, UiIcon, UiAvatar, UiRating).
- No `alert(`, `confirm(` or `v-html` in any provider page or portal component; user text rendered with `{{ }}`.
- Super-admin pages and `src/components/Navbar.vue` stay unchanged.
- No backend changes; pages keep the endpoints they already call.
- Every data-loading page: skeleton while loading, empty state, error state with a Retry button.
- Prices via `formatRM` (`RM 1,234.00`, `—` for missing); dates via `formatDate` (`20 Sep 2027`).
- No horizontal page scroll at 375px; tables turn into stacked cards below 768px.
- Feature parity: every action a page offered before still exists after (listed per task when the task starts, from the old file).
- Customers' contact details appear only where they already did (order and quotation details).

## Review Focus

1. **A brand-new provider with nothing yet** (no orders, quotes, packages, reviews): dashboard shows "All caught up", `RM 0.00`, empty states; never `NaN`/`undefined`. Pinned in Task 1 (`revenueTotals([])`, `actionItems([], [])`).
2. **Orders or quotations with missing populated fields** (deleted package or customer → `null`): pages show `—`, never crash. Checked per page in Tasks 4–5 with a null-field order in the browser.
3. **A failed status update** (server 400/403): the row keeps its old state, an error toast shows, badges stay right. Pinned in Task 4 (store refresh only after success) and checked in the browser.
4. **Double-clicking an action button**: the button shows loading and is disabled until the request ends; one request only. Checked in Tasks 4–5.
5. **Long text** (1000-char special requests, long business names) wraps at 375px. Checked in Task 12's crawl.

---

### Task 1: Provider work helpers and confirm store

**Files:**
- Create: `src/utils/providerWork.js`, `src/utils/__tests__/providerWork.test.js`
- Create: `src/stores/confirm.js`, `src/stores/__tests__/confirm.test.js`

**Interfaces:**
- Produces: `actionItems(orders, quotations, now = new Date()) → [{ key, count, label, to }]` (keys in order `quotes`, `confirm`, `verify`, `events`; all four always returned); `revenueTotals(orders, now = new Date()) → { week, month, allTime }`; `upcomingEvents(orders, now = new Date(), limit = 5) → order[]`; `providerOrderStatus(status) → { label, tone }`; `providerQuotationStatus(status) → { label, tone }`; `nextOrderStep(order) → { status, label } | null`.
- Produces: `useConfirmStore()` with state `{ open, title, message, confirmLabel, tone }` and actions `ask(options) → Promise<boolean>`, `answer(result: boolean)`.

- [ ] **Step 1: Write the failing tests** (`now = new Date(2027, 8, 15, 12)`, a Wednesday)
  - `actionItems` counts: quotations `pending`+`reviewed` → `quotes`; orders `status:'pending'` → `confirm`; `paymentStatus:'pending_verification'` and not cancelled → `verify`; `status:'confirmed'|'preparing'` with `eventDate` within 7 days of today → `events`. Fixture: orders `[{status:'pending'},{status:'pending',paymentStatus:'pending_verification'},{status:'cancelled',paymentStatus:'pending_verification'},{status:'confirmed',eventDate:'2027-09-18'},{status:'confirmed',eventDate:'2027-09-30'}]`, quotations `[{status:'pending'},{status:'reviewed'},{status:'quoted'}]` → counts `quotes 2, confirm 2, verify 1, events 1`; labels `'2 quotes to price'`, `'2 orders to confirm'`, `'1 bank transfer to verify'`, `'1 event in the next 7 days'`; `to` = `/provider/quotations?tab=new`, `/provider/orders?tab=new`, `/provider/orders?tab=payment`, `/provider/events`. `actionItems([], [])` → four items, all `count: 0`. Non-array input treated as `[]`.
  - `revenueTotals`: paid + not cancelled, by `createdAt`; week from Monday 00:00 local, month from the 1st. Fixture: paid 100 on 14 Sep, paid 200 on 2 Sep, paid 50 on 30 Aug, `pending_verification` 999 on 14 Sep, paid+cancelled 70 on 14 Sep → `{ week: 100, month: 300, allTime: 350 }`. `revenueTotals([])` → all `0`. Non-numeric `totalAmount` counts as 0.
  - `upcomingEvents`: excludes cancelled/completed and events before today; ascending by `eventDate`; respects `limit`.
  - `providerOrderStatus`: `pending → 'New order', amber`; `confirmed → 'Confirmed', blue`; `preparing → 'Preparing', blue`; `completed → 'Completed', green`; `cancelled → 'Cancelled', red`; unknown → pending's.
  - `providerQuotationStatus`: `pending|reviewed → 'Needs a quote', amber`; `quoted → 'Quote sent', blue`; `quotedEdited → 'Updated quote sent', blue`; `accepted → 'Accepted', green`; `rejected → 'Declined', red`.
  - `nextOrderStep`: `pending → {status:'confirmed', label:'Confirm order'}`; `confirmed → {status:'preparing', label:'Start preparing'}`; `preparing → {status:'completed', label:'Mark completed'}`; `completed`/`cancelled` → `null`.
  - confirm store: `ask({title:'Delete package?', message:'m', confirmLabel:'Delete', tone:'danger'})` sets `open` and fields; `answer(true)` resolves `true` and closes; a second `ask` while open resolves the first with `false`; defaults `confirmLabel 'Confirm'`, `tone 'primary'`.

- [ ] **Step 2: Run** `npx vitest run src/utils/__tests__/providerWork.test.js src/stores/__tests__/confirm.test.js`. Expected: FAIL (modules missing).
- [ ] **Step 3: Implement** both modules.
- [ ] **Step 4: Run** the same command. Expected: PASS. Then `npx vitest run` — all green.
- [ ] **Step 5: Commit** `git commit -m "Add provider work helpers and confirm dialog store"`.

### Task 2: Portal shell, routing and shared styles

**Files:**
- Create: `src/layouts/ProviderLayout.vue`, `src/components/portal/PortalSidebar.vue`, `src/components/ui/UiConfirmHost.vue`, `src/components/ui/UiTabs.vue`, `src/stores/providerWork.js`, `src/styles/portal.css`
- Modify: `src/router/index.js`, `src/main.js` (import `portal.css`), every `src/views/CateringProvider*.vue` (remove `<Navbar />` and its import/registration), `src/views/Chat.vue` (no `Navbar`; fits either layout)

**Interfaces:**
- Consumes: Task 1 helpers and confirm store.
- Produces: `useProviderWorkStore()` — state `{ orders, quotations, loading, error, loaded }`; getters `items` (`actionItems`), `badges` (`{ orders: confirm+verify, quotations: quotes }`); action `refresh()` (loads `orderAPI` provider list + `quotationAPI` list in parallel; keeps previous data on failure and sets `error`). Pages call `refresh()` after a successful mutation.
- Produces: `UiTabs` props `tabs: [{ value, label, count? }]`, `modelValue`; emits `update:modelValue`; `role="tablist"`, arrow-key navigation.
- Produces: portal classes `.pp-page`, `.pp-head`, `.pp-title`, `.pp-sub`, `.pp-actions`, `.pp-toolbar`, `.pp-stats`, `.pp-stat`, `.pp-table` (stacked cards below 768px via `data-label`), `.pp-grid-2`.
- Routes: `/provider` (component `ProviderLayout`, meta `{ requiresAuth: true, role: 'cateringProvider', requiresApproval: true }`) with children `dashboard, orders, quotations, reviews, menu, events, inventory, logistics, reports, profile, chat` (same names/components as today; `reviews` added in Task 11 — until then the sidebar link is omitted). `/provider` redirects to `/provider/dashboard`.

- [ ] **Step 1:** Build the layout: sidebar 248px fixed on ≥1024px (logo → `/provider/dashboard`, business avatar + name, "View my shop" → `/caterers/<own id>`, grouped links with icons and badges from `badges` and the chat store's unread count, Sign out at the bottom); below 1024px a 60px top bar with menu button opening the sidebar as an off-canvas drawer (overlay, Esc closes, closes on navigation). Content area: `<main class="pp-main">` with `<router-view>`. Mount `UiToast` and `UiConfirmHost`. Layout calls `providerWork.refresh()` on mount and starts chat unread polling like Navbar did.
- [ ] **Step 2:** Nest the routes, delete `<Navbar />` from provider pages, make `Chat.vue` drop Navbar and size to its container in both layouts.
- [ ] **Step 3: Verify** in the browser as `provider@catering.com`: every provider route renders once inside the new shell (one sidebar), at 1280 and 375; drawer opens/closes; no console errors; `/provider` → dashboard; customer `/chat` unchanged. `npx vitest run` green.
- [ ] **Step 4: Commit** `git commit -m "Add provider portal layout, sidebar and routing"`.

### Task 3: Action dashboard

**Files:** Modify `src/views/CateringProviderDashboard.vue` (rewrite).

- [ ] **Step 1:** Rebuild: greeting with business name and today's date; "Needs your action" card listing non-zero `items` as links with counts (all zero → "All caught up" empty state); stats row: revenue this week, this month (`revenueTotals`), upcoming events count, rating ★ and review count (`catererAPI.get(own id)`; `New` when no reviews); "Upcoming events" (`upcomingEvents`, 5) and "Recent orders" (5 newest, status badges via `providerOrderStatus`, link to orders); quick links (Add package → menu, Messages, View my shop). Skeleton/error+Retry from the store's state.
- [ ] **Step 2: Verify** as a demo caterer (non-zero data) and as `provider@catering.com` (zero data: "All caught up", `RM 0.00`, no NaN). No console errors.
- [ ] **Step 3: Commit** `git commit -m "Turn the provider dashboard into an action list"`.

### Task 4: Orders with row actions

**Files:** Modify `src/views/CateringProviderOrders.vue` (rewrite template/styles; keep API calls).

- [ ] **Step 1:** List the old page's features before editing (ledger). Tabs via `UiTabs` and `?tab=`: `new` (status pending), `active` (confirmed/preparing), `payment` (`pending_verification`), `completed`, `cancelled`, `all`; search by order number/customer. Each row/card: order number, customer, event date, guests, total, status + payment + delivery badges, primary button from `nextOrderStep`, "Verify payment" when `pending_verification` (confirm dialog: marks paid), delivery status select, Details modal (all fields the old page showed). Cancel/delete keep a danger confirm dialog. Buttons show loading and are disabled while a request runs; after success → toast + local update + `providerWork.refresh()`; on failure → error toast, row unchanged.
- [ ] **Step 2: Verify** as a demo caterer: confirm → preparing → completed on a test order; verify a bank transfer; failed request (e.g. stop backend briefly or invalid transition) leaves the row; badge counts update; 375px cards. No `alert(`/`confirm(` left (`grep`).
- [ ] **Step 3: Commit** `git commit -m "Rebuild provider orders with next-step actions"`.

### Task 5: Quotations

**Files:** Modify `src/views/CateringProviderQuotations.vue`.

- [ ] **Step 1:** List the old features (pricing editor, PDF generation/upload, edit sent quote, delete, filters). Tabs `new` (pending/reviewed), `sent` (quoted/quotedEdited), `accepted`, `declined`, `all` via `?tab=`; rows with `providerQuotationStatus`; "Price this quote" / "Edit quote" opens the existing pricing flow inside `UiModal`; all pop-ups → toasts/inline errors/confirm dialog; `providerWork.refresh()` after sending.
- [ ] **Step 2: Verify** end-to-end: customer requests a quote (UI or API) → provider prices it → PDF link works → customer sees "Quote received". No pop-ups left.
- [ ] **Step 3: Commit** `git commit -m "Rebuild provider quotations in the portal design"`.

### Task 6: Menu management

**Files:** Modify `src/views/CateringProviderMenu.vue`.

- [ ] **Step 1:** List features; rebuild as package cards (photo, price per pax / lump sum, pax range, dish count) with Add/Edit in `UiModal`, food items list with categories and availability toggle; image upload kept; delete via confirm dialog; alerts → toasts/inline errors.
- [ ] **Step 2: Verify** add/edit/delete a package and a food item; the change shows on the public caterer page.
- [ ] **Step 3: Commit** `git commit -m "Rebuild provider menu management"`.

### Task 7: Events and reports

**Files:** Modify `src/views/CateringProviderEvents.vue`, `src/views/CateringProviderReports.vue`.

- [ ] **Step 1:** Events: calendar/list in portal styling, event detail modal, today highlighted. Reports: stat cards and the existing charts/tables restyled; date filters kept; alert → toast.
- [ ] **Step 2: Verify** both with demo data and empty data.
- [ ] **Step 3: Commit** `git commit -m "Restyle provider events and reports"`.

### Task 8: Inventory

**Files:** Modify `src/views/CateringProviderInventory.vue`.

- [ ] **Step 1:** List features; restyle tables (stacked on mobile), forms in `UiModal`, low-stock badges; 13 pop-ups → toasts/inline errors/confirm dialog.
- [ ] **Step 2: Verify** add/edit/adjust/delete an item; no pop-ups.
- [ ] **Step 3: Commit** `git commit -m "Restyle provider inventory"`.

### Task 9: Equipment and logistics

**Files:** Modify `src/views/CateringProviderEquipmentLogistics.vue`.

- [ ] **Step 1:** List features; restyle pack lists/equipment views; 18 pop-ups → toasts/inline errors/confirm dialog.
- [ ] **Step 2: Verify** generate/edit a pack list and update equipment; no pop-ups.
- [ ] **Step 3: Commit** `git commit -m "Restyle provider equipment and logistics"`.

### Task 10: Profile and messages

**Files:** Modify `src/views/CateringProviderProfile.vue`, `src/views/Chat.vue` (provider view polish only).

- [ ] **Step 1:** Profile in sections (Shop branding with logo/banner preview, Operations, Banking, Documents, Password) using UiInput/UiCard; "View my shop" link; save results as toasts; inline field errors.
- [ ] **Step 2: Verify** each section saves; the public profile reflects branding changes; chat works for provider at 1280/375.
- [ ] **Step 3: Commit** `git commit -m "Restyle provider profile and messages"`.

### Task 11: Reviews page

**Files:** Create `src/views/provider/ProviderReviews.vue`; Modify `src/router/index.js`, `src/components/portal/PortalSidebar.vue`.

- [ ] **Step 1:** Page reads `catererAPI.get(own id)` (rating, reviewCount) and `catererAPI.reviews(own id, page)`; shows average with stars, count, paginated list (name, stars, date, comment as text), empty state "No reviews yet" with a hint that reviews come from completed orders; link "See them on my shop". Route `reviews`, sidebar link under Sales.
- [ ] **Step 2: Verify** as a demo caterer (reviews) and `provider@catering.com` (empty).
- [ ] **Step 3: Commit** `git commit -m "Add provider reviews page"`.

### Task 12: Verification and docs

- [ ] **Step 1:** Crawl every provider route at 1280 and 375 as a demo caterer and as `provider@catering.com`: no overflow, no console errors, long-text check. Regression: customer pages and super-admin pages load.
- [ ] **Step 2:** `grep -nE "alert\(|confirm\(|v-html"` over provider views, `src/views/provider`, `src/components/portal`, `src/layouts/ProviderLayout.vue`. Expected: none.
- [ ] **Step 3:** `npx vite build` (success), `npx vitest run` and backend `npm test` (green).
- [ ] **Step 4:** README: provider portal section (pages, dashboard actions, demo caterer login). `npm run seed` so data is clean. Commit `git commit -m "Document the provider portal"`.
