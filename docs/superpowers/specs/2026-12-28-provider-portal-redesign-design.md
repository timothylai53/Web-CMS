# Provider Portal Redesign — Design

**Status:** approved in conversation (option B, "go with B, start building"), 28 Dec 2026.

## Intent

The customer storefront now looks like a real marketplace. The caterer side still uses the old
navy sidebar and blue/teal styling, browser pop-ups, and a dashboard of plain counters. The goal is
for the caterer half to look and work like a real seller portal (think a Shopee or GrabFood merchant
centre) when the project is demoed: same green CaterFlow design, and a dashboard that tells the
caterer what needs doing next.

## Goals

- One provider layout for every `/provider/*` page: light sidebar with the CaterFlow logo, business
  name and a "View my shop" link; groups **Overview** (Dashboard), **Sales** (Orders, Quotations,
  Reviews), **Menu**, **Operations** (Events, Inventory, Logistics, Reports), then **Profile** and
  **Messages**. Count badges on items waiting for the caterer. On phones the sidebar becomes an
  off-canvas menu behind a top bar.
- **Action dashboard:** "Needs your action" list (quotes to price, orders to confirm, bank transfers
  to verify, events in the next 7 days), revenue this week and this month, upcoming events, rating
  and review count, recent orders. An "all caught up" state when nothing is waiting.
- **Row actions** in Orders and Quotations: the next step (confirm, start preparing, mark completed,
  verify payment, update delivery, price a quote) is a button on the row or card, with a confirm
  dialog where the step can't be undone.
- Every provider page rebuilt with the storefront UI kit (`src/components/ui`), tokens and status
  badges; loading skeleton, empty state and error state with Retry on each data-loading page.
- No browser `alert()` / `confirm()` anywhere in the provider pages: toasts for results, a styled
  confirm dialog for destructive steps, inline errors in forms.
- New **Reviews** page so caterers can read what customers wrote (average, count, paginated list).

## Non-goals

- Super-admin pages (they keep `Navbar.vue` until a later round).
- Backend changes: every page keeps the API calls and data it already uses. The dashboard summary is
  computed in the browser from the orders and quotations the provider already loads; Reviews reads
  the existing public caterer endpoints with the provider's own id.
- New business features beyond the dashboard actions, row actions and Reviews page.

## Anti-goals

- Losing any existing provider feature (quote pricing and PDF, menu/package editing and image
  upload, events calendar, reports, inventory, logistics/pack lists, profile documents and banking).
- Showing customers' private data anywhere it wasn't shown before.

## Approaches

- **A. Restyle only** — same pages, new components, pop-ups replaced. Lowest risk; dashboard stays
  a set of counters.
- **B. Restyle + action dashboard + row actions** — chosen. Same as A, plus the dashboard becomes a
  to-do list and Orders/Quotations get next-step buttons. More work in two pages; this is what makes
  it feel like a working seller portal.
- C. New backend summary endpoint for the dashboard — rejected for now: the provider already loads
  all its orders and quotations, so a tested browser helper gives the same numbers without API changes.

## Decided

- Same design system as the storefront (tokens, Plus Jakarta Sans, green primary, UiButton/UiCard/
  UiBadge/UiModal/UiInput…). No new libraries.
- Built on a new branch, `feat/provider-portal`, inline execution with TDD for helpers and stores,
  browser verification for pages.

## Left to the builder

- Exact page layouts within the design system, the provider-facing wording of statuses, and which
  steps need a confirm dialog (rule: anything that cancels, deletes or can't be undone).
