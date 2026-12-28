# Admin Portal Redesign — Design

**Status:** approved in conversation ("go with your design, add the platform activity view too"),
28 Dec 2026.

## Intent

The customer storefront and the caterer portal now share one green CaterFlow design. The super-admin
area still uses the old dark `Navbar.vue` sidebar, browser pop-ups and four plain pages, so it looks
like a different app. The goal is a platform back office that looks finished when the project is
demoed: the admin sees what needs reviewing, how the marketplace is doing, and can act on caterers
and accounts without leaving the page.

## Goals

- **One admin layout** for every `/superadmin/*` page, built from the provider portal shell: white
  sidebar with the icon-strip option (shared preference), "Admin" tag instead of "Seller", phone
  drawer behind a top bar. Menu groups: **Overview** (Dashboard, Activity), **Caterers** (Applications,
  Change requests, Caterers), **People** (Users), **System** (Settings, Sign-in activity). Count
  badges on Applications and Change requests that refresh on their own, like the provider badges.
- **Dashboard:** number cards (customers, live caterers, paid order value this month, open items to
  review), a "Needs your action" list (applications, change requests; "all caught up" when empty),
  newest applications, recent failed sign-ins.
- **Applications** (new caterers) and **Change requests** (approved caterers' pending profile
  changes): tabs (Pending / Approved / Rejected for applications), a table, and a details dialog with
  contact, address and documents and the Approve / Reject buttons. Rejecting asks for a reason
  (required). Change requests can be approved or rejected one field at a time or all at once.
- **Platform activity** (new): paid order value and order count for a chosen range (30 days, 90 days,
  12 months), average order value, average rating; a monthly bar chart of paid value for the last 6
  months; orders by status; top caterers by paid value; latest orders across all caterers; latest
  reviews.
- **Caterers directory** (new): every approved caterer with orders, paid value, rating and review
  count, active/suspended, join date; search and sort; link to their public shop; suspend/reactivate.
- **Users:** search, role filter (all / customers / caterers), details dialog, suspend/reactivate
  with a confirm dialog.
- **Settings:** platform status, switches for maintenance mode and sign-ups, export CSV, clean up.
- **Sign-in activity:** its own page instead of a pop-up, with filters (all / failed / successful)
  and search by email.
- Every page uses the storefront UI kit and tokens, with loading skeleton, empty state and error
  state with Retry. No `alert()` / `confirm()`: toasts, styled confirm dialog, inline errors.
- **Demo history:** the seed gives each demo caterer a few extra completed, paid orders spread over
  the last 6 months (no reviews attached), so the activity chart has something to show.
- **Clean test data:** backend tests delete the accounts (and anything attached to them) they
  create, so the admin lists stop filling with "Test Provider" rows.

## Non-goals

- Editing or deleting reviews, orders or caterer content from the admin side (read-only oversight).
- Payouts, commission or refunds; roles beyond the single super-admin.
- Changing approval rules or the provider/customer apps.

## Anti-goals

- Losing any current admin feature (approve/reject applications and change requests, document
  viewing, suspend/reactivate, config switches, CSV export, cleanup, sign-in log).
- Exposing private fields (passwords, reset tokens, bank details beyond what Approvals shows today)
  in the new endpoints.
- Counting unpaid or cancelled orders as platform value.

## Approaches

- **A. Restyle the four pages only** — least work; no view of marketplace activity.
- **B. Restyle + platform activity and caterers directory with new admin endpoints** — chosen. Adds
  two read-only aggregate endpoints so the numbers come from MongoDB, not from shipping every order
  to the browser.
- C. Compute activity in the browser from raw order/review lists — rejected: there is no admin
  endpoint for all orders, and sending every order to the browser grows with the platform.

## Decided

- **New endpoints** (super-admin only, read-only):
  - `GET /api/admin/activity?range=30d|90d|12m` → totals (paid value, paid orders, all orders,
    average paid order, quotations, reviews, average rating), `monthly` (last 6 months of paid
    value and count, oldest first, empty months as 0), `byStatus`, `topCaterers` (5), `recentOrders`
    (8), `recentReviews` (6). "Paid" means `paymentStatus: 'paid'`.
  - `GET /api/admin/caterers` → approved caterers with `orders`, `paidValue`, `rating`,
    `reviewCount`, `isActive`, `createdAt`, `businessName`, `logo`, `address` (the model has no
    separate city/state fields).
  - `GET /api/admin/statistics` also returns `pendingChangeRequests` (caterers with any pending flag)
    and `paidValueThisMonth`.
- Shared portal shell: `PortalSidebar` takes its menu, tag and shop block as props so the provider
  and admin layouts use the same component; a new `AdminLayout` with nested `/superadmin` routes.
  Existing URLs keep working (`/superadmin/provider-approval` → Applications,
  `/superadmin/user-management` → Users).
- No chart library: bars are drawn with CSS like the provider Reports page.
- Test cleanup via an `after()` hook that deletes users whose email ends in `@test.local` and their
  menus, packages, orders, quotations and reviews, connecting with the backend's own `.env`.
- Built on branch `feat/admin-portal`; TDD for endpoints, helpers and stores; browser checks at
  1280px and 375px for every page.

## Left to the builder

- Exact layouts within the design system, wording of statuses and empty states, which columns
  collapse on phones, and which actions need a confirm dialog (rule: suspending, rejecting, and
  anything that can't be undone).
