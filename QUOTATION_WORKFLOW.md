# Quotation Workflow

Every CaterFlow booking starts as a quote: the customer describes the event, the caterer prices it,
and the customer accepts and pays. This page follows one quote from request to review, with the
rules the server enforces at each step.

```
Customer requests ──► pending ──► (reviewed) ──► quoted / quotedEdited ──► accepted ──► order
                         │                                │
                         └──────── rejected ◄─────────────┘   (customer declines)
```

## 1. The customer requests a quote

**Where:** a package page (`/packages/:id`), from **Browse caterers** or a caterer's profile.

The customer picks dishes, drinks and desserts within the package's limits, sets the guest count
(the estimated price updates as they go), and fills in the event: date, time, place, event type and
any notes. Caterer and package pages need an account: a signed-out visitor is sent to sign in or
register and then brought back to the page they opened. (The home page and **Browse caterers** stay
open to everyone.)

`POST /api/quotations` (customers only). The server checks that:

- the caterer is approved and active, and the package belongs to that caterer;
- the event date is valid and not in the past;
- the caterer can take the date: it gives at least their notice period (**Shop profile → notice**,
  3 days by default), it isn't a day they closed, and they haven't reached their bookings-per-day
  limit on it (counting non-cancelled orders).

- the customer hasn't already got an open request for the same package on the same day. If they
  have, the server answers 409 naming that request, and the form asks whether to send another
  anyway (for example for a second event that day);
- they haven't sent more than 60 quote requests in the last minute.

Searching **Browse caterers** with a date (`GET /api/caterers?date=YYYY-MM-DD`) hides caterers who
can't take that day, without revealing their calendar settings. The date, guests and area then follow
the customer to the caterer and package pages, where the quote form fills them in.

The package page loads the caterer's calendar (`GET /api/caterers/:id/availability`), so the date
field starts at the earliest bookable day, lists the next closed or full days, and shows the problem
as soon as a date is picked. Caterers close days and set the limit under **Events** in their portal
(`GET/PUT /api/provider/availability`).

The quote is saved as `pending`, and both the customer and the caterer are emailed (when SendGrid
is set up; otherwise the email is skipped and logged).

## 2. The caterer prices it

**Where:** **Quotations** in the caterer portal (`/provider/quotations`). New requests also show on
the dashboard's to-do list and as a sidebar badge.

The caterer opens a request on a full-page editor, sets the price and a message, and the quote PDF
preview updates as they type. The suggested price uses the same rules as the estimate the customer
saw on the package page (`src/utils/pricing.js`), including extra guests on fixed-price sets, and
adds waiters or the venue only if the customer asked for them. The PDF lists the package, waiters, venue and extra items; if the
price the caterer typed differs from those lines, the difference shows as a **Price adjustment** so
the lines always add up to the total. The caterer's internal notes are never printed on it. Sending it:

1. uploads the PDF (`POST /api/quotations/upload-pdf`: PDF only, up to 10 MB, saved under a random
   name so the link can't be guessed);
2. saves the quote (`PUT /api/quotations/:id`) with the amount, message and PDF link, and the status
   `quoted` (or `quotedEdited` when a sent quote is revised).

Rules: a caterer can only change their own quotes; the status can only be `pending`, `reviewed`,
`quoted` or `quotedEdited`; the PDF link must be one uploaded through step 1; and nothing can change
once the customer has accepted or declined. The customer is emailed when the quote changes.

**Expiry:** a priced quote is valid for 7 days, or until the start of the event day if that comes
sooner (`validUntil`, set in `backend/utils/quoteExpiry.js`). Re-sending a quote restarts the 7 days.
Both sides see "Valid until …" or "Expired on …"; quotes sent before expiry existed never expire.

## 3. The customer accepts or declines

**Where:** **My quotations** (`/quotations`), with tabs for All, Awaiting quote, Quoted, Accepted and
Declined. Each quote shows the total, the price per guest and a link to the PDF.

- **Accept** (`PUT /api/quotations/:id/accept`): only a quote that has been priced (`quoted` or
  `quotedEdited`, amount above zero) and hasn't expired. The date is checked again: if the caterer
  has since closed it or filled it, the accept is refused with a message. The customer goes straight
  to payment.
- **Time to pay:** an accepted quote must be paid within **48 hours**, or by the start of the event
  day if that comes first. **My quotations** shows "Pay by …". After that the quote goes back to the
  caterer as an expired quote they can send again (it is reopened the next time either side opens
  their quotes list, or when the customer tries to pay). Quotes accepted before this rule have no
  deadline.
- **Decline** (`PUT /api/quotations/:id/reject`): any quote not yet accepted or declined, including
  one still waiting for a price.

The caterer is emailed either way.

## 4. The customer pays

**Where:** `/payment`. The total is worked out on the server from the accepted quote
(`backend/services/pricing.js`): **quoted amount + 5% service fee + RM 50 delivery**.

| Method | How it works | Order's payment status |
|---|---|---|
| Card, FPX, GrabPay | A Stripe payment is created for the server's total (`POST /api/payment/create-payment-intent`); the server checks its amount, quote and customer. The order is saved **before** the card is charged or the bank page opens, so money never arrives without an order behind it | `pending`, then `paid` once Stripe confirms it |
| Bank transfer / DuitNow QR | The caterer's bank details (or QR) are shown with the exact amount. The customer can attach a photo or PDF of the transfer slip from the payment page or **My orders** (`POST /api/orders/:id/transfer-slip`); the caterer sees it under the order and when verifying | `pending_verification` until the caterer checks it |

Stripe needs a key in `backend/.env`; without one, bank transfer still works.

A payment is marked `paid` by whichever notices it first: the customer's success page, the orders
list re-checking unpaid online orders, or Stripe's webhook (`POST /api/payment/webhook`, which needs
`STRIPE_WEBHOOK_SECRET`). The caterer is told once. If a card is declined, paying again replaces that
unpaid attempt; an attempt that is still processing or already paid is never replaced.

## 5. The order is created

`POST /api/orders`. The server checks the quote is accepted and belongs to this customer, that the
time to pay hasn't run out, and that the caterer hasn't since closed or filled the date. It allows
only one active order per quote, and a quote whose booking was cancelled can't be paid again (the
customer requests a new quote). The event date, time, place,
guests, dishes and price always come from the quote, so they are exactly what the caterer priced;
the customer can only correct their contact details and add special requests. The order also
stores the subtotal, service fee and delivery fee, so **My orders** and the payment page can offer a
**receipt PDF** once it is paid (`src/utils/receipt.js`).

## 6. The caterer runs the order

**Where:** **Orders** in the caterer portal.

- **Verify payment** marks a bank transfer as received (`paid`). A paid order can't be marked unpaid
  again; the only way back is to cancel it and send the refund.
- **Confirm order**, **Start preparing** and **Mark completed** move it through
  `pending → confirmed → preparing → completed`; delivery is tracked separately. **Mark completed**
  needs the payment received and the event day to have come.
- Completed and cancelled orders are final: their status can't change again.
- An order with a payment on record (a transfer to check, paid or refunded) can't be deleted, only
  cancelled, so the money trail stays.

### Cancelling and refunds

| Who | When | How |
|---|---|---|
| Customer | Order still `pending` | **Cancel order** in **My orders**, with an optional reason |
| Customer | `confirmed` or `preparing` | **Request cancellation** with a reason. The caterer sees "Wants to cancel" and either cancels it (reason filled in as "Cancelled at your request") or keeps it, with an optional message |
| Caterer | Any open order | **Cancel order**, with a reason the customer is shown |

Cancelling a `paid` order makes its payment **Refund to send** (`refund_pending`). The caterer's
**Payments** tab and dashboard list refunds due; **Send refund** refunds a card, FPX or GrabPay
payment through Stripe, and for a bank transfer the caterer marks it sent after transferring the money
back. The customer is told at each step and sees the reason, who cancelled and the refund status. If
a customer cancels after saying they transferred the money, the caterer checks whether it arrived:
**It arrived, refund it** or **No money came**.
- **Pack list** starts a draft pack list in **Logistics** with the event filled in (one per order).

## Tidying up after the event day

An hourly job (`backend/services/housekeeping.js`, started with the server) looks at records whose
event day has passed:

| Record | What happens |
|---|---|
| Quote request never priced | Becomes **Expired**; the customer is told and can request again |
| Order never confirmed | Cancelled automatically; any payment becomes a refund; both sides are told |
| Confirmed or preparing order | The caterer is reminded once, the day after, to mark it completed |
| Paid order still not completed a week after the event | Completed for the caterer, so the customer can review it |

Each change only applies if the record hasn't changed since it was read, so it is safe to run while
people use the site, and a second run changes nothing.

## Notifications

Each step above also adds a notification for the other side (`backend/services/notifications.js`):
quote requested, quote ready or updated, accepted, declined, expired, order placed or cancelled (with
the reason), transfer slip sent, payment received, cancellation requested or declined, refund sent,
order status changes, reminders to complete an event, and new reviews. Customers see them in the bell on the top bar;
caterers in **Notifications** in the portal sidebar, with an unread badge. Both refresh every minute
(`GET /api/notifications`, `PUT /api/notifications/:id/read`, `PUT /api/notifications/read-all`).

## 7. The customer reviews it

Once an order is `completed`, **My orders** shows **Write a review**: 1 to 5 stars and an optional
comment, once per order. The review appears on the caterer's profile and in their **Reviews** page.

## Where it lives in the code

| Part | Files |
|---|---|
| Request form | `src/views/storefront/PackagePage.vue`, `src/utils/quoteRequest.js`, `src/utils/quoteDraft.js` |
| Customer quotes | `src/views/Quotations.vue`, `src/stores/quotations.js` |
| Caterer quotes | `src/views/CateringProviderQuotations.vue` |
| Payment | `src/views/Payment.vue`, `src/utils/checkout.js`, `src/utils/orderActions.js`, `backend/routes/payment.js`, `backend/services/pricing.js`, `backend/services/orderPayments.js` |
| Order rules | `backend/utils/orderRules.js` (status and payment moves, time to pay, transfer slips), `backend/services/quoteLapse.js`, `src/utils/orderActions.js`, `src/utils/providerWork.js` |
| Tidy-up | `backend/utils/housekeeping.js` (the rules), `backend/services/housekeeping.js` (the job) |
| Transfer slips | `src/components/TransferSlipUpload.vue`, `backend/routes/order.js` |
| Availability | `backend/utils/availability.js`, `backend/services/availability.js`, `src/utils/availability.js` |
| Notifications | `backend/routes/notifications.js`, `src/stores/notifications.js`, `src/components/NotificationBell.vue` |
| API | `backend/routes/quotation.js`, `backend/routes/order.js` |
| Data | `backend/models/Quotation.js`, `backend/models/Order.js`, `backend/models/Notification.js` |
| Tests | `backend/tests/journey.test.mjs` (a whole booking), `orders.test.mjs`, `cancellations.test.mjs`, `orderRules.test.mjs`, `transferSlips.test.mjs`, `quoteRequests.test.mjs`, `housekeeping.test.mjs`, `reviews.test.mjs`, `availability.test.mjs`, `availabilityRules.test.mjs`, `quoteExpiry.test.mjs`, `notifications.test.mjs`; `src/utils/__tests__/pricing.test.js`, `quoteRequest.test.js`, `quoteExpiry.test.js`, `availability.test.js`, `receipt.test.js`, `orderActions.test.js` |

## Not built yet

- A customer compares quotes by requesting one from each caterer; there is no side-by-side view.
