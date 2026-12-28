# CaterFlow — Catering Management System

A multi-provider catering marketplace built solo as my Final Year Project at Universiti Utara Malaysia (UUM). Customers can browse packages from different caterers, customise a menu, then place and pay for an order or ask for a quotation. Caterers run their menus, orders, kitchen inventory and events from their own dashboard. A super admin approves new caterers and manages the platform.

## Features

**Customers**
- Find caterers by area, guest count, price per guest and rating
- Caterer profiles with packages, photos and reviews from completed orders
- Customise a package's food, drinks and desserts within its limits, with the price updating live as the guest count (pax) changes
- Request a quote with event details, dietary notes and special requests (guests can fill in the form first and sign in to send it)
- Accept a quote and pay online with Stripe (card, FPX, GrabPay) or by bank transfer / DuitNow QR
- Order history with cancellation and 1–5 star reviews, quotation tracking, and chat with the caterer
- **CaterFlow AI**: a Gemini-powered assistant that recommends caterers and packages based on budget, guest count and location

**Catering providers**
- Sign up with an F&B licence; super admin approval required
- Menu and package management, isolated per provider
- Order and quotation handling, event calendar, and delivery status tracking
- Kitchen inventory, equipment and logistics tracking
- Sales reports and a dashboard

**Super admin**
- Approve or reject caterer applications and changes to live caterers' details
- Platform activity (paid value, orders, top caterers, reviews) and a caterers directory
- Suspend or reactivate accounts, change access settings, export users and review sign-in activity

**Platform**
- JWT authentication with role-based routes for customer, provider and super admin
- Password reset and order emails through SendGrid
- File uploads in chat
- Automated tests: Vitest unit tests (frontend) and API tests (backend)

## Tech stack

| Part | Technology |
| --- | --- |
| Frontend | Vue 3, Vite, Pinia, Vue Router, Axios |
| Backend | Node.js, Express, Mongoose, express-validator, Multer |
| Database | MongoDB |
| Integrations | Stripe (payments), SendGrid (email), Google Gemini (AI assistant) |
| Auth | JWT, bcrypt |
| Testing | Vitest, Node test runner |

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
  migrations/        data migration scripts
```

## Running locally

Prerequisites: Node.js 20.19+ or 22.12+ and MongoDB. A local MongoDB Community Server on
`127.0.0.1:27017` is easiest (Windows: `winget install MongoDB.Server`, which runs as the `MongoDB` service).

```bash
# 1. Backend
cd backend
cp .env.example .env        # set MONGODB_URI, JWT_SECRET and any API keys
npm install
npm run seed                # wipes and recreates sample data (see below)
npm run dev                 # http://localhost:5000

# 2. Frontend (in a second terminal, from the project root)
cp .env.example .env
npm install
npm run dev                 # http://localhost:5173
```

Stripe, SendGrid and Gemini keys are optional for local development:

- Without SendGrid, emails are skipped and logged to the console.
- Without Stripe, card, FPX and GrabPay are unavailable; bank transfer / QR still works.
- Without Gemini, the AI assistant replies with a fallback message.

### Test accounts

`npm run seed` **wipes** users, packages, foods, quotations, orders and reviews, then creates:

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

These reviews are **not real**. Remove the demo data (`backend/seed/demoData.js`) before any real launch.

### Tests

```bash
npm test                    # frontend unit tests (Vitest)
cd backend
npm test                    # API tests: needs the backend running on :5000 and the seed loaded
```

The API tests add "Test Biz" caterers to the database; run `npm run seed` again afterwards for a clean storefront.

## Customer storefront

| Page | Route | Who |
|---|---|---|
| Home (search, featured caterers) | `/` | everyone |
| Browse caterers (filters, sort) | `/caterers` | everyone |
| Caterer profile (packages, reviews) | `/caterers/:id` | everyone |
| Package and quote request | `/packages/:id` | everyone (sign in to send) |
| My quotations | `/quotations` | customers |
| My orders (cancel, review) | `/orders` | customers |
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
| Orders | `/provider/orders` | Tabs by stage (new, active, payment to verify, completed, cancelled); the next step on each row: confirm, start preparing, mark paid, complete |
| Quotations | `/provider/quotations` | Price a request on a full-page editor with a PDF preview, edit a sent quote |
| Reviews | `/provider/reviews` | Average rating and every review from completed orders |
| Packages & dishes | `/provider/menu` | Packages (per guest or lump sum) and the dishes customers can pick in each |
| Events | `/provider/events` | Month calendar and a "coming up" list of confirmed events |
| Inventory | `/provider/inventory` | Ingredients and equipment, stock adjustments, low-stock and expiry alerts |
| Logistics | `/provider/logistics` | Pack lists per event: check equipment out, check it back in with damage or loss |
| Reports | `/provider/reports` | Booked and paid value for a period, orders by status, top packages, CSV and PDF export |
| Messages | `/provider/chat` | Chat with customers |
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

- [System documentation](SYSTEM_DOCUMENTATION.md)
- [Full feature list](FEATURES_LIST.md)
- [Quotation workflow](QUOTATION_WORKFLOW.md)
- [Kitchen inventory system](KITCHEN_INVENTORY_SYSTEM.md)
- [Role system](ROLE_SYSTEM_RESTRUCTURE.md)
- [Test guide](TEST_GUIDE.md) and [test results](TEST_RESULTS.md)

## Author

**Timothy Lai Jun Hong**, Software Engineering, UUM: [GitHub](https://github.com/timothylai53) · [Portfolio](https://timothylai53.github.io/) · [LinkedIn](https://www.linkedin.com/in/timothy-lai-jun-hong-597442118/)
