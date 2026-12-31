# CaterFlow — Catering Management System

[![Tests](https://github.com/timothylai53/Web-CMS/actions/workflows/tests.yml/badge.svg)](https://github.com/timothylai53/Web-CMS/actions/workflows/tests.yml)

A multi-provider catering marketplace built solo as my Final Year Project at Universiti Utara Malaysia (UUM). Customers can browse packages from different caterers, customise a menu, then place and pay for an order or ask for a quotation. Caterers run their menus, orders, kitchen inventory and events from their own dashboard. A super admin approves new caterers and manages the platform.

## Features

**Customers**
- Find caterers by area, guest count, price per guest and rating; searching with a date hides caterers who can't take it, and the date and guests carry through to the quote form
- Caterer profiles with packages, photos and reviews from completed orders
- Customise a package's food, drinks and desserts within its limits, with the price updating live as the guest count (pax) changes
- Request a quote with event details, dietary notes and special requests (anyone can browse caterers; opening a caterer or package asks visitors to sign in or register, then brings them back)
- Accept a quote and pay online with Stripe (card, FPX, GrabPay) or by bank transfer / DuitNow QR, attaching the transfer slip
- Order history with cancellation (or a cancellation request once confirmed) and refunds, branded PDF receipts and 1–5 star reviews, quotation tracking, and chat with the caterer
- Dates a caterer can't take (too soon, closed or fully booked) are flagged before the request is sent; quotes are valid for 7 days, and sending the same request twice asks first
- Notifications in the top bar for quotes, payments and order updates
- **CaterFlow AI**: a Gemini-powered assistant that recommends caterers and packages based on budget, guest count and location

**Catering providers**
- Sign up with an F&B licence; super admin approval required
- Menu and package management, isolated per provider
- Order and quotation handling, event calendar, and delivery status tracking
- Pricing a request starts from a suggested price worked out with the same rules as the estimate the customer saw (group discounts, extra guests on fixed-price sets, waiters and venue only if asked for); the quote goes out as a branded PDF whose lines add up to the total
- Close days on the calendar and limit bookings per day; notifications for new requests, payments and reviews
- Kitchen inventory, equipment and logistics tracking, with pack lists started from an order
- Sales reports and a dashboard, with CSV and PDF export
- Reminders to mark finished events completed; paid orders are completed for them a week after the event

**Super admin**
- Approve or reject caterer applications and changes to live caterers' details
- Platform activity (paid value, orders, top caterers, reviews) and a caterers directory
- Suspend or reactivate accounts, change access settings, export users and review sign-in activity

**Platform**
- JWT authentication with role-based routes for customer, provider and super admin
- Sign-in protection: 5 wrong passwords lock an account for 15 minutes (30 from one IP address), and
  password reset emails go out at most once a minute per account
- Pages load when first opened, so the first visit downloads only the home page
- Password reset and order emails through SendGrid
- An hourly tidy-up: quote requests never priced before the event day expire, and orders never
  confirmed by the event day are cancelled (any payment becomes a refund)
- Security headers on every API response, and request limits (per address, plus per account for
  quote requests, chat messages and the AI assistant)
- File uploads in chat
- Private files (transfer slips, quote PDFs, chat attachments) open only from a signed link that lasts
  12 hours; the API hands it to whoever may see the order, quote or conversation. Photos stay public
- Automated tests: Vitest unit tests (frontend), API tests (backend, including one that walks a whole
  booking from search to review) and Playwright browser tests (a customer and a caterer book, price,
  pay and download a receipt; every page opens without errors), plus ESLint code checks

## Tech stack

| Part | Technology |
| --- | --- |
| Frontend | Vue 3, Vite, Pinia, Vue Router, Axios |
| Backend | Node.js, Express, Mongoose, express-validator, Multer |
| Database | MongoDB |
| Integrations | Stripe (payments), SendGrid (email), Google Gemini (AI assistant) |
| Auth | JWT, bcrypt |
| Testing | Vitest, Node test runner, Playwright, ESLint |

## Project structure

```
src/                 Vue frontend
  views/storefront/  public storefront: landing, caterer list, caterer profile, package page
  views/             customer account, provider (CateringProvider*) and super admin pages (views/admin)
  components/ui/     shared UI kit (buttons, inputs, modals, ratings, toasts)
  components/storefront/  storefront pieces (top bar, footer, caterer and package cards, reviews)
  layouts/           customer, provider and admin layouts
  styles/            design tokens and base styles
  stores/            Pinia stores: auth, menu, orders, toast
  utils/             tested helpers (pricing, formatting, redirects, status labels)
  services/api.js    Axios client
backend/
  server.js          Express entry point
  routes/            auth, caterers, reviews, menu, order, quotation, payment, provider, admin, inventory, chat, ai
  models/            User, Menu, Order, Quotation, Review, InventoryItem, PackList, Message
  seed/              demo caterers, packages and reviews for local use
  tests/             API tests (node:test)
  services/          SendGrid email and Gemini recommendation services
  middleware/        JWT authentication
```

## Running locally

Prerequisites: Node.js 20.19+ or 22.12+ and MongoDB. A local MongoDB Community Server on
`127.0.0.1:27017` is easiest (Windows: `winget install MongoDB.Server`, which runs as the `MongoDB` service).

```bash
# 1. Backend
cd backend
cp .env.example .env        # set MONGODB_URI, JWT_SECRET (required) and any API keys
npm install
npm run seed                # wipes and recreates sample data (see below)
npm run dev                 # http://localhost:5000

# 2. Frontend (in a second terminal, from the project root)
cp .env.example .env
npm install
npm run dev                 # http://localhost:5173
```

The backend refuses to start without `JWT_SECRET` and warns if it is still the example value.
Stripe, SendGrid and Gemini keys are optional for local development:

- Without SendGrid, emails are skipped and logged to the console.
- Without Stripe, card, FPX and GrabPay are unavailable; bank transfer / QR still works. With Stripe,
  set `STRIPE_WEBHOOK_SECRET` too so payments are confirmed even if the customer closes the page.
- Without Gemini, the AI assistant replies with a fallback message.

### Test accounts

`npm run seed` **wipes** users, packages, foods, quotations, orders, reviews and messages, then creates:

| Role | Email | Password |
|---|---|---|
| Super Admin | superadmin@catering.com | superadmin123 |
| Catering Provider | provider@catering.com | provider123 |
| Customer | customer@example.com | customer123 |

### Demo data (local use only)

The seed also creates **demo data for local use** so the storefront isn't empty: 5 fictional caterers
(Malay, Chinese, Indian, healthy corporate, fusion) with packages and menus, 4 demo customers, and
28 completed orders with reviews. All demo accounts use the password `demo12345` (emails end in
`@demo.caterflow.local`). Photos load from Unsplash, so they need an internet connection.

It also leaves work in every portal: orders and quotes at different stages for `customer@example.com`
and the demo caterers, one new caterer application (Warisan Kampung Catering, with sample PDF
documents) and one business-name change from Green Leaf for the super admin. The demo caterers' bank
accounts are made up, so the bank transfer option has details to show.

These reviews are **not real**. Remove the demo data (`backend/seed/demoData.js`) before any real launch.

### Tests

```bash
npm test                    # frontend unit tests (Vitest)
npm run lint                # code checks for src/ and backend/ (ESLint)
npm run test:e2e            # browser tests (Playwright): needs the seed loaded, see TEST_GUIDE.md
cd backend
npm test                    # API tests: needs the backend running on :5000 and the seed loaded
```

The API tests add "Test Biz" caterers to the database; run `npm run seed` again afterwards for a clean storefront.

Everything runs on GitHub Actions for every push and pull request
([`.github/workflows/tests.yml`](.github/workflows/tests.yml)), in three jobs: lint, frontend tests and
build; the API tests against a fresh MongoDB loaded with the seed; and the browser tests in Chromium
against their own seeded database.

## Demo walkthrough

A 10-minute script that follows one booking from quote to review across all three roles. Run
`npm run seed` first, then open each role in its **own browser tab** (sign-ins are kept per tab, so
the three can stay signed in side by side). Run the seed again afterwards to reset everything.

| Role | Sign in as | Password |
|---|---|---|
| Customer (Jane) | customer@example.com | `customer123` |
| Caterer (Golden Dragon Banquet) | goldendragon@demo.caterflow.local | `demo12345` |
| Caterer with lots of data (Dapur Mak Long) | maklong@demo.caterflow.local | `demo12345` |
| Super admin | superadmin@catering.com | `superadmin123` |

### 1. Customer: find a caterer and ask for a quote (signed out, then Jane)

1. Open http://localhost:5173. On the home page, search with a place, a date and a guest count.
2. On **Browse caterers**, filter by area, price per guest or rating and sort the list.
3. Open **Dapur Mak Long**. Signed out, you are asked to sign in or create an account first. Sign in
   as Jane: you land on Dapur Mak Long's page, with photos, packages, opening hours and reviews.
4. Open the **Kenduri Klasik** package, pick dishes within the package limits and change the guest
   count: the price updates as you go, and the group discount starts at 300 guests.
5. Fill in the event details and press **Request quote** to send it.

### 2. Customer: accept a quote and pay (Jane)

1. Open **My quotations** (`/quotations`). Golden Dragon has already priced Jane's dim sum party at RM 2,350.
   Press **Accept quote**, then **Accept and pay**.
2. On the payment page, choose **Bank transfer**. The caterer's bank details appear with the exact
   amount (quote + 5% service fee + RM 50 delivery = RM 2,517.50). Press **Pay**.
   Card, FPX and GrabPay go through Stripe and need a Stripe test key in `backend/.env`.
3. The confirmation page shows the order number and "Verifying payment".
4. Open **Messages** (`/chat`): there is an unread message from Golden Dragon. Reply to it.
5. The bell on the top bar lists Jane's notifications. Clicking one marks it read and opens its page.

### 3. Caterer: verify the transfer and run the order (Golden Dragon)

1. Sign in as Golden Dragon. The dashboard's **Needs your action** list shows 1 order to confirm and
   1 bank transfer to verify, and the sidebar badges match.
2. Open **Orders**. On Jane's new order press **Verify payment**, then **Mark as paid**.
3. Press **Confirm order**. The order moves to **In progress**, then use **Start preparing** and
   **Mark completed** as the event happens. The delivery menu on the row tracks delivery separately.
4. **Messages** shows Jane's reply.

### 4. Customer: track the order and leave a review (Jane)

1. Open **My orders** (`/orders`). Jane's Golden Dragon order now shows as paid and confirmed, or as
   completed with **Write a review** if you finished it in step 3.
2. The completed **Rasa Fusion Kitchen** order also shows **Write a review**: give it stars and a comment.
   The review appears on Rasa Fusion's profile page and in that caterer's **Reviews** page.
   The Dapur Mak Long order shows "Reviewed ★5". Paid orders have a **Receipt** button that downloads a PDF.
3. **My account** (`/account`) edits Jane's details and password.

### 5. Caterer with a busy shop (Dapur Mak Long)

Sign in as Mak Long to show the rest of the seller portal:

- **Dashboard**: new quote requests, an order to confirm, a transfer to verify and events this week.
- **Quotations**: open a request and price it on the full-page editor; the PDF preview updates as you
  type. Aisyah's and Hafiz's requests are still waiting.
- **Events**: the month calendar and the "coming up" list. Two days are closed (striped); pick a day
  to close or reopen it, and set how many events Mak Long can take in a day (2 in the seed).
- **Orders**: in an order's details, **Pack list** starts a pack list in **Logistics** with the event filled in.
- **Notifications**: new quote requests, payments and reviews, with an unread badge in the sidebar.
- **Packages & dishes**, **Inventory** and **Logistics**: menus, stock alerts and equipment pack lists.
- **Reports**: booked and paid value for a period, with CSV and PDF export.
- **Shop profile**: cover photo, logo, gallery, opening hours, documents and bank details.

### 6. Super admin: approve and oversee

Sign in as the super admin:

1. **Dashboard**: platform numbers and what needs action (badges on Applications and Change requests).
2. **Applications**: Warisan Kampung Catering is waiting. Press **Review**, open each document (the
   PDFs open in the page), then **Approve** it, or **Reject** with a reason. Approved, it appears in
   the storefront's caterer list.
3. **Change requests**: Green Leaf wants to rename itself "Green Leaf Catering Co.". Approve or
   reject it.
4. **Platform activity**: paid value, orders and ratings for the last 30 days, 90 days or 12 months.
   Jane's order counts as paid value once Golden Dragon has verified the transfer.
5. **Caterers** and **Users**: search, suspend or reactivate an account, export users as CSV.
6. **Settings** and **Sign-in activity**: maintenance mode, sign-up switches, recent and failed sign-ins.

### 7. Phones and tablets

Every page works at phone width. Open the browser's device toolbar (F12, then Ctrl+Shift+M) at
375 px: the storefront gets a bottom tab bar, the portals get a menu button, and wide tables turn into
stacked cards (they also do this on tablets when the columns don't fit).

## Customer storefront

| Page | Route | Who |
|---|---|---|
| Home (search, featured caterers) | `/` | everyone |
| Browse caterers (filters, sort) | `/caterers` | everyone |
| Caterer profile (packages, reviews) | `/caterers/:id` | everyone |
| Package and quote request | `/packages/:id` | everyone (sign in to send) |
| My quotations | `/quotations` | customers |
| My orders (cancel or request cancellation, refunds, review) | `/orders` | customers |
| Payment / confirmation | `/payment`, `/payment/success/:orderId` | customers |
| Messages | `/chat` | customers |
| My account (details, password) | `/account` | customers |

Sign in as **customer@example.com** / `customer123` to see every stage with demo data: a reviewed
order, a completed order waiting for a review, an upcoming event, a quote ready to accept, a request
the caterer hasn't priced yet and an unread message.

Old links (`/home`, `/menu`, `/cart`, `/checkout`) redirect to the new pages. Providers and super
admins use their dashboards under `/provider/*` and `/superadmin/*`.

### Main flow

1. A provider creates packages and food items (**Menu Management**).
2. A customer browses caterers, opens a package, picks dishes and **requests a quotation**.
3. The provider prices the quotation (a PDF is generated).
4. The customer accepts it in **My quotations** and pays (subtotal + 5% service fee + RM 50 delivery).
5. The provider manages the order and delivery status and, for bank transfers, marks it as paid.
6. Once the order is completed, the customer can leave a 1–5 star review from **My orders**; it appears on the caterer's profile.

## Provider portal

Caterers sign in and land on a seller portal at `/provider/*`: a light sidebar (with badges for work
waiting) on desktop and a menu button on phones. Every page works at phone width, and actions use
in-page dialogs and messages instead of browser pop-ups.

| Page | Route | What it's for |
|---|---|---|
| Dashboard | `/provider/dashboard` | To-do list (new quote requests, orders to confirm, transfers to verify, events in the next 7 days), revenue this month, upcoming events |
| Orders | `/provider/orders` | Tabs by stage (new, active, payments, completed, cancelled); the next step on each row: confirm, start preparing, mark paid, complete, send a refund, answer a cancellation request |
| Quotations | `/provider/quotations` | Price a request on a full-page editor with a PDF preview, edit a sent quote |
| Reviews | `/provider/reviews` | Average rating and every review from completed orders |
| Packages & dishes | `/provider/menu` | Packages (per guest or lump sum) and the dishes customers can pick in each |
| Events | `/provider/events` | Month calendar and a "coming up" list of confirmed events; close days and set a bookings-per-day limit |
| Inventory | `/provider/inventory` | Ingredients and equipment, stock adjustments, low-stock and expiry alerts |
| Logistics | `/provider/logistics` | Pack lists per event: check equipment out, check it back in with damage or loss |
| Reports | `/provider/reports` | Booked and paid value for a period, orders by status, top packages, CSV and PDF export |
| Messages | `/provider/chat` | Chat with customers |
| Notifications | `/provider/notifications` | New requests, accepted and declined quotes, orders, payments and reviews |
| Shop profile | `/provider/profile` | Cover photo, logo, gallery, order rules, opening hours, documents, banking, password |

To try it with full demo data, sign in as a demo caterer, e.g. **maklong@demo.caterflow.local** /
`demo12345` (Dapur Mak Long). Its seed includes open quote requests, an order to confirm, a bank
transfer to verify and events in the next few days, so the dashboard has work to act on. Badges refresh
every minute while the portal is open. `provider@catering.com` shows the portal for a caterer with no orders yet.

## Admin portal

The super admin signs in and lands on an admin portal at `/superadmin/*`, with the same sidebar and
phone menu as the provider portal. Badges on Applications and Change requests show work waiting and
refresh every minute.

| Page | Route | What it's for |
|---|---|---|
| Dashboard | `/superadmin/dashboard` | Platform numbers, what needs your action, new applications, failed sign-ins |
| Platform activity | `/superadmin/activity` | Paid value, orders and ratings for the last 30 days, 90 days or 12 months; six-month chart, top caterers, latest orders and reviews |
| Applications | `/superadmin/applications` | Review new caterers with their documents; approve, or reject with a reason |
| Change requests | `/superadmin/change-requests` | Approve or reject a live caterer's new business name, bank account or documents |
| Caterers | `/superadmin/caterers` | Every approved caterer with orders, paid value and rating; suspend or reactivate |
| Users | `/superadmin/users` | Customers and caterers, account details, suspend or reactivate |
| Settings | `/superadmin/settings` | Maintenance mode, customer and caterer sign-ups, user CSV export, clean-up |
| Sign-in activity | `/superadmin/sign-ins` | Recent successful and failed sign-ins |

Sign in as **superadmin@catering.com** / `superadmin123` to try it. The old links
`/superadmin/provider-approval` and `/superadmin/user-management` redirect to the new pages.

## More documentation

- [Quotation workflow](QUOTATION_WORKFLOW.md): one quote from request to review, with the rules at each step
- [Kitchen inventory and logistics](KITCHEN_INVENTORY_SYSTEM.md): ingredients, equipment and pack lists
- [Testing guide](TEST_GUIDE.md): the automated tests and a manual checklist
- [API reference](API_REFERENCE.md): every endpoint, who may call it, and the limits

## Author

**Timothy Lai Jun Hong**, Software Engineering, UUM: [GitHub](https://github.com/timothylai53) · [Portfolio](https://timothylai53.github.io/) · [LinkedIn](https://www.linkedin.com/in/timothy-lai-jun-hong-597442118/)
