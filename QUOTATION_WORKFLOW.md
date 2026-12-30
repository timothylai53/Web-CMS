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
any notes. Signed out, the form is kept in the browser while they sign in, then they come back to it.

`POST /api/quotations` (customers only). The server checks that:

- the caterer is approved and active, and the package belongs to that caterer;
- the event date is valid and not in the past.

The quote is saved as `pending`, and both the customer and the caterer are emailed (when SendGrid
is set up; otherwise the email is skipped and logged).

## 2. The caterer prices it

**Where:** **Quotations** in the caterer portal (`/provider/quotations`). New requests also show on
the dashboard's to-do list and as a sidebar badge.

The caterer opens a request on a full-page editor, sets the price and a message, and the quote PDF
preview updates as they type. Sending it:

1. uploads the PDF (`POST /api/quotations/upload-pdf`: PDF only, up to 10 MB, saved under a random
   name so the link can't be guessed);
2. saves the quote (`PUT /api/quotations/:id`) with the amount, message and PDF link, and the status
   `quoted` (or `quotedEdited` when a sent quote is revised).

Rules: a caterer can only change their own quotes; the status can only be `pending`, `reviewed`,
`quoted` or `quotedEdited`; the PDF link must be one uploaded through step 1; and nothing can change
once the customer has accepted or declined. The customer is emailed when the quote changes.

## 3. The customer accepts or declines

**Where:** **My quotations** (`/quotations`), with tabs for All, Awaiting quote, Quoted, Accepted and
Declined. Each quote shows the total, the price per guest and a link to the PDF.

- **Accept** (`PUT /api/quotations/:id/accept`): only a quote that has been priced (`quoted` or
  `quotedEdited`, amount above zero). The customer goes straight to payment.
- **Decline** (`PUT /api/quotations/:id/reject`): any quote not yet accepted or declined, including
  one still waiting for a price.

The caterer is emailed either way.

## 4. The customer pays

**Where:** `/payment`. The total is worked out on the server from the accepted quote
(`backend/services/pricing.js`): **quoted amount + 5% service fee + RM 50 delivery**.

| Method | How it works | Order's payment status |
|---|---|---|
| Card, FPX, GrabPay | A Stripe payment is created for the server's total (`POST /api/payment/create-payment-intent`); the server checks its amount, quote and customer before creating the order | `paid` once Stripe confirms it |
| Bank transfer / DuitNow QR | The caterer's bank details (or QR) are shown with the exact amount | `pending_verification` until the caterer checks it |

Stripe needs a key in `backend/.env`; without one, bank transfer still works.

## 5. The order is created

`POST /api/orders`. The server checks the quote is accepted and belongs to this customer, and allows
only one active order per quote (a cancelled one can be replaced). The event date, time, place,
guests, dishes and price always come from the quote, so they are exactly what the caterer priced;
the customer can only correct their contact details and add special requests.

## 6. The caterer runs the order

**Where:** **Orders** in the caterer portal.

- **Verify payment** marks a bank transfer as received (`paid`).
- **Confirm order**, **Start preparing** and **Mark completed** move it through
  `pending → confirmed → preparing → completed`; delivery is tracked separately.
- Completed and cancelled orders are final: their status can't change again.
- The customer can cancel an order themselves while it is still `pending`.

## 7. The customer reviews it

Once an order is `completed`, **My orders** shows **Write a review**: 1 to 5 stars and an optional
comment, once per order. The review appears on the caterer's profile and in their **Reviews** page.

## Where it lives in the code

| Part | Files |
|---|---|
| Request form | `src/views/storefront/PackagePage.vue`, `src/utils/quoteRequest.js`, `src/utils/quoteDraft.js` |
| Customer quotes | `src/views/Quotations.vue`, `src/stores/quotations.js` |
| Caterer quotes | `src/views/CateringProviderQuotations.vue` |
| Payment | `src/views/Payment.vue`, `src/utils/checkout.js`, `backend/routes/payment.js`, `backend/services/pricing.js` |
| API | `backend/routes/quotation.js`, `backend/routes/order.js` |
| Data | `backend/models/Quotation.js`, `backend/models/Order.js` |
| Tests | `backend/tests/orders.test.mjs`, `backend/tests/reviews.test.mjs`, `src/utils/__tests__/pricing.test.js`, `quoteRequest.test.js` |

## Not built yet

- Quotes don't expire; a priced quote can be accepted at any time.
- A customer compares quotes by requesting one from each caterer; there is no side-by-side view.
