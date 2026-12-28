# CaterFlow CMS – Catering Management System

A multi-vendor catering platform (Vue 3 + Vite frontend, Node/Express + MongoDB backend) with three roles: **customer**, **catering provider** and **super admin**.

This project is set up to run **on localhost only**.

## Requirements

- Node.js 20.19+ or 22.12+
- MongoDB Community Server running locally on `127.0.0.1:27017`
  (Windows: `winget install MongoDB.Server` – it runs as the `MongoDB` Windows service)

## 1. Configure the backend

Create `backend/.env`:

```env
PORT=5000
MONGODB_URI=mongodb://127.0.0.1:27017/catering_management
JWT_SECRET=change-me-to-a-long-random-string
NODE_ENV=development
APP_BASE_URL=http://localhost:5173

# Optional – features are skipped/disabled if left empty
SENDGRID_API_KEY=
EMAIL_FROM=
STRIPE_SECRET_KEY=
GEMINI_API_KEY=
```

- Without `SENDGRID_API_KEY`/`EMAIL_FROM`, emails are skipped (logged to the console).
- Without `STRIPE_SECRET_KEY`, card/FPX/GrabPay payments are unavailable; "Direct Bank Transfer / QR" still works.
- Without `GEMINI_API_KEY`, the AI assistant replies with a fallback message.

The frontend reads `VITE_API_URL` from `.env` (already set to `http://localhost:5000/api`).

## 2. Install and seed

```sh
npm install
cd backend
npm install
npm run seed
```

`npm run seed` **wipes** the users, packages, foods, quotations, orders and reviews, then creates the test accounts:

| Role | Email | Password |
|---|---|---|
| Super Admin | superadmin@catering.com | superadmin123 |
| Catering Provider | provider@catering.com | provider123 |
| Customer | customer@example.com | customer123 |

### Demo data (local use only)

The seed also creates **demo data for local use** so the storefront isn't empty:
5 fictional caterers (Malay, Chinese, Indian, healthy corporate, fusion) with
packages and menus, 4 demo customers, and 28 completed orders with reviews.
All demo accounts use the password `demo12345` (emails end in `@demo.caterflow.local`).
Photos are loaded from Unsplash, so they need an internet connection.

These reviews are **not real**. Remove the demo data (`backend/seed/demoData.js`)
before any real launch.

## 3. Run

In two terminals:

```sh
cd backend
npm run dev
```

```sh
npm run dev
```

Open http://localhost:5173.

## 4. Test

```sh
npm test            # frontend unit tests (Vitest)
cd backend
npm test            # API tests – needs the backend running on :5000 and the seed loaded
```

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

Old links (`/home`, `/menu`, `/cart`, `/checkout`) redirect to the new pages.
Providers and super admins keep their dashboards under `/provider/*` and `/superadmin/*`.

## Main flow

1. Provider creates packages and food items (**Menu Management**).
2. Customer browses caterers → opens a package → picks dishes and **requests a quotation**
   (guests can fill the form first; it is kept while they sign in).
3. Provider prices the quotation (a PDF is generated).
4. Customer accepts it in **My quotations** → payment (subtotal + 5% service fee + RM 50 delivery).
5. Provider manages the order status, delivery status and, for bank transfers, marks it as paid.
6. Once the order is completed, the customer can leave a 1–5 star review from **My orders**;
   it appears on the caterer's profile.
