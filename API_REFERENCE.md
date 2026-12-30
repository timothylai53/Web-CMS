# CaterFlow API reference

Every endpoint the Express backend serves, grouped by area. The route files in
[`backend/routes/`](backend/routes) are the source of truth; this page says who may call each
endpoint and what it is for.

## How it works

- **Base URL:** `http://localhost:5000/api` when running locally.
- **Signing in:** `POST /auth/login` returns a token. Send it on every private request as
  `Authorization: Bearer <token>`. Tokens last 7 days, but the account is re-checked on every
  request, so a deactivated or rejected account loses access at once.
- **Who can call it** (the "Who" column):
  - **Anyone:** no token needed.
  - **Signed in:** any account. Routes that act on a record also check that it is yours: your
    order, your quote, a conversation you're in.
  - **Caterer:** an approved, active caterer. Routes check that the record belongs to that caterer.
  - **Admin:** the super admin.
- **Errors** come back as JSON `{ "message": "..." }` with a plain-English message that the pages
  show as-is. The status codes are:

  | Code | Meaning |
  |---|---|
  | 400 | The request has a problem the message explains |
  | 401 | Not signed in, or the token expired |
  | 403 | Signed in, but this isn't yours or your role can't do it |
  | 404 | Not found |
  | 409 | Duplicate quote request (see below) |
  | 413 | Too large |
  | 429 | Too many requests, with a `Retry-After` header |
  | 503 | Maintenance mode |

- **Limits:**
  - 1200 requests a minute per address.
  - Per account: 60 quote requests, 60 chat messages and 20 AI assistant questions a minute.
  - Request bodies up to 1 MB. Sign-up and the caterer profile allow 50 MB, because they send
    pictures and documents inside the JSON.
  - File uploads: transfer slips 5 MB, chat files 10 MB.
- **Query strings** are read as plain text only, so `?providerId[$ne]=x` is just a string.
- **Uploaded files** are served from `/api/uploads/...` under random, unguessable names. Package
  and dish photos (`foods`, `packages`) are public. Transfer slips, quote PDFs and chat files
  (`slips`, `quotations`, `chat`) open only from a signed link that lasts 12 hours: every API answer
  that includes one of these paths adds `?expires=…&sig=…`, so anyone allowed to see the order,
  quote or conversation gets a working link. A bare, changed or expired link answers `403`. The
  signature uses `FILE_LINK_SECRET`, or `JWT_SECRET` when that isn't set.

`GET /api/health` answers `200` when the server is up (CI uses it).

## Accounts: `/auth`, `/users`

| Method | Path | Who | What it does |
|---|---|---|---|
| POST | `/auth/register` | Anyone | Create a customer account, or apply as a caterer (with business documents) |
| POST | `/auth/login` | Anyone | Sign in with email or username; repeated wrong passwords lock sign-in for a while |
| GET | `/auth/verify` | Anyone | Check a token is still valid |
| POST | `/auth/forgot-password` | Anyone | Email a reset link (the reply is the same whether or not the email exists) |
| POST | `/auth/reset-password` | Anyone | Set a new password with the link's token |
| GET | `/auth/providers` | Anyone | Approved caterers: business name, email and join date |
| GET | `/users/profile` | Signed in | Your profile |
| PUT | `/users/profile` | Signed in | Change your name, phone, address or username (never your role or email) |
| PUT | `/users/change-password` | Signed in | Change your password; needs the current one |
| GET | `/users` | Admin | All accounts |

## Finding caterers: `/caterers`, `/menu` (public parts)

| Method | Path | Who | What it does |
|---|---|---|---|
| GET | `/caterers` | Anyone | Live caterers with price range, rating and areas. With `?date=YYYY-MM-DD` each says `availableOnDate` (calendar settings stay private) |
| GET | `/caterers/stats` | Anyone | Live counts for the landing page |
| GET | `/caterers/:id` | Anyone | One caterer's public profile and packages |
| GET | `/caterers/:id/availability` | Anyone | Days a customer can pick for an event with this caterer |
| GET | `/caterers/:id/reviews` | Anyone | Reviews, 10 per page (`?page=`) |
| GET | `/menu/packages` | Anyone | Packages of live caterers (`?providerId=` for one caterer) |
| GET | `/menu/packages/:id` | Anyone | One package |
| GET | `/menu/foods` | Anyone | Dishes of live caterers (`?providerId=` for one caterer) |
| GET | `/menu/foods/available` | Anyone | The same, only dishes marked available |

## Quotes: `/quotations`

| Method | Path | Who | What it does |
|---|---|---|---|
| POST | `/quotations` | Signed in (customer) | Ask a caterer for a quote. Refused if the day can't be booked. An open request for the same package and day gets `409` with `code: "duplicate-request"`; send `confirmDuplicate: true` to send it anyway |
| GET | `/quotations/my-quotations` | Signed in | Your quote requests |
| GET | `/quotations` | Caterer, Admin | A caterer's requests (an admin sees all) |
| GET | `/quotations/:id` | Signed in | One request: the customer who asked, the caterer it went to, or an admin |
| PUT | `/quotations/:id` | Caterer | Price, edit or decline a request (not once it has expired) |
| PUT | `/quotations/:id/accept` | Signed in (customer) | Accept a priced quote while it is valid (7 days); starts the 48 hours to pay |
| PUT | `/quotations/:id/reject` | Signed in (customer) | Decline a quote |
| DELETE | `/quotations/:id` | Caterer | Delete one of your requests |
| POST | `/quotations/upload-pdf` | Caterer | Attach a PDF to a quote |

## Orders and payment: `/orders`, `/payment`

| Method | Path | Who | What it does |
|---|---|---|---|
| POST | `/orders` | Signed in (customer) | Place the order for an accepted quote, by card/FPX/GrabPay (Stripe) or bank transfer |
| GET | `/orders/my-orders` | Signed in | Your orders |
| GET | `/orders` | Caterer | Your orders as a caterer |
| GET | `/orders/:id` | Signed in | One order: its customer, its caterer, or an admin |
| POST | `/orders/:id/verify-payment` | Signed in (customer) | Re-check an online payment with Stripe after a redirect |
| POST | `/orders/:id/transfer-slip` | Signed in (customer) | Attach a bank transfer slip (JPG, PNG, WebP or PDF, up to 5 MB) |
| PUT | `/orders/:id/cancel` | Signed in (customer) | Cancel before the caterer confirms, with an optional reason |
| PUT | `/orders/:id/cancel-request` | Signed in (customer) | Ask the caterer to cancel a confirmed order |
| PUT | `/orders/:id/cancel-request/decline` | Caterer | Turn a cancellation request down |
| PUT | `/orders/:id/refund` | Caterer | Send the refund for a cancelled, paid order |
| PUT | `/orders/:id/status` | Caterer | Confirm, prepare, complete or cancel (only moves the rules allow) |
| PUT | `/orders/:id/payment` | Caterer | Mark a transfer received or not received |
| PUT | `/orders/:id/delivery` | Caterer | Update delivery progress |
| DELETE | `/orders/:id` | Caterer | Delete an order with no payment on record |
| POST | `/payment/create-payment-intent` | Signed in (customer) | Start a Stripe payment for an accepted quote |
| POST | `/payment/webhook` | Stripe | Stripe confirms a payment directly (signed by Stripe) |
| GET | `/payment/:id` | Anyone | A live caterer's bank details for the payment page |

## Reviews and notifications: `/reviews`, `/notifications`

| Method | Path | Who | What it does |
|---|---|---|---|
| POST | `/reviews` | Signed in (customer) | Review one of your completed orders (1–5 stars, once per order) |
| GET | `/reviews/mine` | Signed in | Your reviews |
| GET | `/notifications` | Signed in | Your 30 newest notifications and the unread count |
| PUT | `/notifications/:id/read` | Signed in | Mark one of yours read |
| PUT | `/notifications/read-all` | Signed in | Mark all read |

## Chat: `/chat`

| Method | Path | Who | What it does |
|---|---|---|---|
| GET | `/chat/conversations` | Signed in | Your conversations, newest first, with unread counts |
| GET | `/chat/messages/:userId` | Signed in | The latest 200 messages with one person |
| POST | `/chat/send` | Signed in | Send a text message (up to 5000 characters) |
| POST | `/chat/send-file` | Signed in | Send an image or document (up to 10 MB) |
| PUT | `/chat/read/:userId` | Signed in | Mark a conversation read |
| GET | `/chat/unread-count` | Signed in | Total unread messages |

Customers can write to any live caterer. A caterer can write to a customer who has asked them for
a quote, booked them or written to them first. The admin can write to anyone. Customers never
write to customers, nor caterers to caterers (`backend/services/chatRules.js`).

## Caterer portal: `/provider`, `/menu` (editing), `/inventory`

| Method | Path | Who | What it does |
|---|---|---|---|
| GET | `/provider/profile` | Caterer | Your full profile, including anything waiting for approval |
| PUT | `/provider/profile/branding` | Caterer | Logo, banner, gallery (up to 12 photos) and description; pictures must be uploaded images or web links. A new business name waits for approval |
| PUT | `/provider/profile/operations` | Caterer | Delivery area, notice (1–30 days), minimum order, open days and hours |
| PUT | `/provider/profile/financial` | Caterer | Bank name, holder and QR (a new account number waits for approval) |
| POST | `/provider/upload-document` | Caterer | Replace a business document (waits for approval) |
| PUT | `/provider/change-password` | Caterer | Change your password |
| GET, PUT | `/provider/availability` | Caterer | Days you're closed and how many events a day you take |
| GET | `/provider/public/:providerId` | Signed in | A caterer's bank details for the payment page |
| POST, PUT, DELETE | `/menu/packages[/:id]` | Caterer | Add, edit or remove your packages |
| POST, PUT, DELETE | `/menu/foods[/:id]` | Caterer | Add, edit or remove your dishes |
| POST | `/menu/packages/upload-image`, `/menu/foods/upload-image` | Caterer | Upload a picture |
| GET, POST | `/inventory/items` | Caterer | Your stock and equipment (`?search=`, `?itemType=`, `?status=`) |
| GET, PUT, DELETE | `/inventory/items/:id` | Caterer | One item |
| POST | `/inventory/items/:id/adjust-stock` | Caterer | Add or use stock, with a reason |
| GET | `/inventory/alerts/low-stock`, `/expiring`, `/expired` | Caterer | Items that need attention |
| GET | `/inventory/statistics` | Caterer | Totals for the inventory page |
| GET, POST | `/inventory/pack-lists` | Caterer | Equipment lists for events |
| POST | `/inventory/pack-lists/from-order` | Caterer | Start a pack list from one of your orders |
| GET, PUT, DELETE | `/inventory/pack-lists/:id` | Caterer | One pack list |
| POST | `/inventory/pack-lists/:id/check-out` | Caterer | Take the equipment out (stock is reserved) |
| POST | `/inventory/pack-lists/:id/check-in` | Caterer | Bring it back, reporting anything lost or damaged |

## Admin: `/admin`

| Method | Path | Who | What it does |
|---|---|---|---|
| GET | `/admin/providers/pending` | Admin | Caterer applications waiting for review |
| GET | `/admin/providers` | Admin | All caterers, any status |
| GET | `/admin/providers/approved` | Signed in | Approved caterers (no documents) |
| PUT | `/admin/providers/:id/approve` | Admin | Approve an application |
| PUT | `/admin/providers/:id/reject` | Admin | Reject an application, with a reason |
| PUT | `/admin/providers/:id/pending-changes/approve` | Admin | Accept a caterer's waiting changes (all, or `fields: [...]`) |
| PUT | `/admin/providers/:id/pending-changes/reject` | Admin | Turn them down |
| GET | `/admin/customers`, `/admin/users` | Admin | Customer and account lists |
| GET | `/admin/users/:id` | Admin | One account |
| PUT | `/admin/users/:id/toggle-status` | Admin | Deactivate or reactivate an account |
| GET | `/admin/caterers` | Admin | Caterer directory with orders, paid value and rating |
| GET | `/admin/statistics` | Admin | Dashboard counts |
| GET | `/admin/activity` | Admin | Activity over a period (`?range=30d`, `90d` or `12m`) |
| GET | `/admin/logs` | Admin | Recent sign-in attempts (`?limit=`, up to 500) |
| GET, PUT | `/admin/config` | Admin | Site settings, including maintenance mode |
| POST | `/admin/maintenance/cleanup` | Admin | Remove expired reset tokens and sign-in logs older than 30 days |

## AI assistant: `/ai`

| Method | Path | Who | What it does |
|---|---|---|---|
| POST | `/ai/chat` | Signed in | Ask the assistant to suggest caterers (uses the Gemini API; 20 a minute) |

## Background jobs

These run inside the server, with no endpoint:

- **Tidy-up (hourly):** expires quote requests never priced before their event day and cancels
  orders never confirmed in time. It also reminds caterers to complete finished events, and
  completes paid ones a week after the event. See
  [`backend/services/housekeeping.js`](backend/services/housekeeping.js).
- **Unpaid quotes:** an accepted quote not paid within 48 hours goes back to the caterer, shown
  as expired, so they can check their calendar and send it again. See [`backend/services/quoteLapse.js`](backend/services/quoteLapse.js).
