# Testing Guide

CaterFlow has two automated test suites and a manual checklist. Both suites run on GitHub Actions
for every push and pull request ([`.github/workflows/tests.yml`](.github/workflows/tests.yml)).

## Automated tests

### Frontend (Vitest)

```bash
npm test                    # from the project root
npm run lint                # ESLint over src/ and backend/ (also run in CI)
```

Unit tests for the logic behind the pages, in `src/**/__tests__/`:

| Area | Test files |
|---|---|
| Prices and checkout | `pricing`, `checkout`, `quoteRequest`, `quoteDraft`, `receipt`, `quotePricing` (the caterer's suggested price matches the customer's estimate; reading the customer's requests) |
| PDFs | `pdfDocuments` (receipt, quotation and sales report: quote number, ringgit amounts, a price adjustment line when the quote differs from the package price, full names, one footer per page) |
| Orders | `orderActions` (cancel or request, time to pay, card order before charge, transfer slips) |
| Long lists | `paging` (Show more) |
| Order, quote and toast stores | `stores/ordersQuotes` (merging an updated order, hiding expired quotes, toasts going away) |
| Dates and quotes | `availability` (closed and full days), `quoteExpiry` |
| Notifications | `stores/notifications`, `format` (time ago) |
| Caterer search and display | `caterers` (including search by date), `format`, `statusLabels`, `assets`, `richText` |
| Sign-in and sessions | `stores/auth`, `session`, `redirect`, `accountForm` |
| Caterer portal | `providerWork` (util and store), `providerReports` |
| Admin portal | `adminActivity`, `adminPeople`, `adminReview`, `stores/adminWork` |
| Animations | `motion` (count-up, stagger, rotating words, reduced motion) |
| Layout and loading | `fitTable` (tables that stack on small screens), `routes` (pages load on demand), `staleChunk`, `scrollLock`, `navPreference`, `confirm` |

### Backend API (Node test runner)

The API tests call a running backend, so start it first:

```bash
cd backend
npm run seed                # the tests sign in as the seed accounts
npm run dev                 # in one terminal
npm test                    # in another
```

| File | What it checks |
|---|---|
| `auth.test.mjs` | Sign-in with a username or an email, username rules |
| `signInLimit.test.mjs` | Lock after 5 wrong passwords (30 per IP address), one reset email per minute |
| `startup.test.mjs` | The server refuses to start without `JWT_SECRET` |
| `account.test.mjs` | Customers edit their details and change their password |
| `orders.test.mjs` | Orders use the accepted quote's details; completed and cancelled orders stay final; completing needs payment and the event day; a paid order can't be marked unpaid; 48 hours to pay and resending; the date is checked again; the Stripe webhook refuses unsigned calls; orders with a payment can't be deleted; quote PDF links; dishes stay on their own caterer's packages |
| `journey.test.mjs` | One booking from start to finish: search by date, request, price, accept, pay by transfer with a slip, verify, confirm, prepare, complete after the event, review |
| `transferSlips.test.mjs` | Customers attach a slip (photo or PDF) to a bank transfer; a new one replaces the old; only while unchecked; the caterer is told |
| `quoteRequests.test.mjs` | A second open request for the same package and day is flagged, unless the customer insists |
| `housekeeping.test.mjs` | The hourly tidy-up: expired requests, unconfirmed orders cancelled, reminders, paid orders completed after a week; running twice changes nothing |
| `fileLinks.test.mjs` | Slips, quote PDFs and chat files open only from the signed link the API gives (bare, changed or expired links refused); photos stay public; a signed quote PDF link sent back is stored plain |
| `security.test.mjs` | Security headers; request limits refuse with 429 and Retry-After, per address or per account |
| `authorization.test.mjs` | Every order, quote, menu, stock and notification route tried as another customer, another caterer and signed out; extra fields can't change owners or prices; filters in the address match plain values only; size limits; no reply carries a password hash |
| `indexes.test.mjs` | The busiest queries use a database index (checked against MongoDB's query plan) |
| `providerSettings.test.mjs` | Caterer order rules and QR are checked like the form; bank account and document changes wait for admin approval; rejected applications; password change; chat read receipts; equipment check-in with losses |
| `cancellations.test.mjs` | Cancelling with a reason, refunds due and sent, customer cancellation requests accepted or declined, a cancelled booking's quote can't be paid again |
| `orderRules.test.mjs` | The order rules on their own: payment and status moves, replacing an unpaid online attempt, the time to pay |
| `reviews.test.mjs` | Only the customer of a completed order can review it, once |
| `availabilityRules.test.mjs`, `availability.test.mjs` | Notice period, closed days and bookings-per-day limits on quote requests and accepts; the caterer's availability settings and public calendar |
| `quoteExpiry.test.mjs` | Quotes valid for 7 days or until the event day; expired quotes can't be accepted; re-sending restarts it |
| `notifications.test.mjs` | Each step of a booking notifies the other side; users only see and mark their own |
| `packLists.test.mjs` | Pack lists from an order: event filled in, one per order, only the caterer's own, not for cancelled orders |
| `caterers.test.mjs`, `packages.test.mjs` | Public caterer and package listings (with who is free on a searched date), package rules (a big-group price must be lower than the normal price) |
| `provider.test.mjs` | The shop profile never changes the sign-in email; bank details only for live caterers |
| `chat.test.mjs` | The conversation list (newest first, unread counts), newest messages first, uploads saved with a safe file type; only customers and caterers message each other (caterers once the customer has been in touch) |
| `admin.test.mjs` | Approvals, change requests, platform activity and paid value |
| `cleanup.test.mjs`, `sampleDocument.test.mjs` | Test clean-up and the seed's sample PDFs |

Test accounts use emails ending in `@test.local` and are deleted after each file, with their
orders, messages and sign-in history. Run `npm run seed` afterwards for a clean demo database.

### Browser tests (Playwright)

A real Chromium clicks through the app against the running API and database. The first time,
install the browser with `npx playwright install chromium`. With the seed loaded:

```bash
npm run test:e2e            # from the project root; starts the API and Vite if they aren't running
```

| File | What it checks |
|---|---|
| `e2e/booking.spec.js` | A customer and a caterer in two browsers: the customer requests a quote (estimate RM 1,250); the caterer sees the same suggested price and the remark, and sends the quote; the customer opens the quote PDF from its signed link (the bare link is refused) and accepts; pays by bank transfer (RM 1,362.50 with fees); the caterer marks the transfer received; the customer downloads a receipt with every amount |
| `e2e/pages.spec.js` | Every customer, caterer and admin page opens for the demo accounts without a script error, a console error or an error message |

The booking test makes its own `@test.local` accounts and removes them at the end. A failed run
keeps a screenshot and a trace in `test-results/` (`npx playwright show-trace <file>`). CI runs
these in their own job.

## Manual checklist

Run `npm run seed` first. Accounts are in the [README](README.md#test-accounts); the
[demo walkthrough](README.md#demo-walkthrough) is the full quote-to-review story.

### Signing in

- [ ] Sign in as `customer@example.com` / `customer123`: you land on the home page.
- [ ] Sign out and sign in with the username `customer` instead: same result.
- [ ] `provider@catering.com` / `provider123` lands on `/provider/dashboard`;
      `superadmin@catering.com` / `superadmin123` lands on `/superadmin/dashboard`.
- [ ] Five wrong passwords for one account, then the right one: "Too many failed sign-ins. Try again
      in 15 minutes."
- [ ] `/orders` while signed out sends you to sign in, then back to `/orders`.

### New caterers and suspended accounts

- [ ] Register as a caterer: the application waits for approval, and signing in says "Your catering
      provider application is pending approval."
- [ ] As the super admin, open **Applications**, review the documents and approve: the caterer can
      now sign in and appears in **Browse caterers**.
- [ ] In **Users**, suspend an account: it can no longer sign in ("Your account has been
      deactivated"). Reactivate it and it works again.

### Quote, order and review

- [ ] Signed out, open a caterer or a package from the home page or **Browse caterers**: you are sent
      to sign in (with a link to register) and come back to that page afterwards.
- [ ] As a customer, open a package, choose dishes and request a quote.
- [ ] As that caterer, price it in **Quotations**; as the customer, accept it and pay by bank transfer.
- [ ] As the caterer, verify the transfer, then confirm, prepare and complete the order. Once it is
      completed or cancelled, its status can no longer change.
- [ ] As the customer, review the completed order in **My orders**; the review shows on the caterer's
      page.
- [ ] Each step above shows up in the other side's notifications (the customer's bell, the caterer's
      **Notifications** page); clicking one marks it read and opens the page it is about.
- [ ] Once the order is paid, **Receipt** in **My orders** downloads a PDF with the subtotal, service
      fee, delivery fee and total.
- [ ] A priced quote shows "Valid until …"; after that date it shows **Expired** and can't be accepted.
- [ ] An accepted quote shows "Pay by …" (48 hours, or the event day if sooner).
- [ ] As the customer, cancel a pending order with a reason; the caterer sees who cancelled and why.
- [ ] On a confirmed order, **Request cancellation**: the caterer sees **Wants to cancel**. Try
      **Keep the order** (the customer gets the message), then request again and **Cancel the order**.
- [ ] Cancel a paid order as the caterer: it shows **Refund to send** under **Payments**; **Send
      refund** marks it refunded and the customer sees the date.
- [ ] A quote whose booking was cancelled shows "Booking cancelled" instead of **Pay now**.
- [ ] **Mark completed** before the event day, or before the payment is in, explains why it can't yet.
- [ ] Search **Browse caterers** with a date a caterer has closed: it is hidden, with a line saying how
      many aren't free; opening another caterer and a package fills in that date and guest count.
- [ ] After paying by bank transfer, **Attach slip** on the confirmation page or in **My orders**; the
      caterer gets a notification and sees **View slip** on the order.
- [ ] Request the same package for the same day twice: the second time asks before sending.

### Caterer calendar and logistics

- [ ] As Dapur Mak Long (`maklong@demo.caterflow.local`), open **Events**: two closed days are striped.
      Close another day, then open one of its packages as a customer: that day is refused, as is any
      day inside the 3-day notice period.
- [ ] Set **Bookings per day** to 0: it is refused. Clear it: no limit.
- [ ] In **Orders**, open an order's details and press **Pack list**: **Logistics** opens the new
      draft with the event filled in. Pressing it again opens the same pack list.

### Phones and tablets

- [ ] At 375 px wide (F12, then Ctrl+Shift+M), every page fits without sideways scrolling and wide
      tables turn into cards.

## If something fails

- **API tests fail with `fetch failed`:** the backend isn't running on port 5000.
- **Every sign-in in the tests returns 429:** an earlier run was stopped before its clean-up, so its
  failed sign-ins still count against this machine. Wait 15 minutes, or let any test file finish:
  its clean-up clears the sign-in history of `@test.local` accounts.
- **The browser keeps an old session:** sessions live in `sessionStorage`, one per tab; sign out or
  close the tab.
