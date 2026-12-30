import Order from '../models/Order.js';
import Quotation from '../models/Quotation.js';
import { payBy } from '../utils/orderRules.js';

// An accepted quote has 48 hours to be paid. After that it goes back to the caterer, shown as
// expired, so they can check their calendar and send it again.
const REOPENED = () => ({ status: 'quotedEdited', validUntil: new Date(), acceptedAt: null });

export const paymentDeadlinePassed = (quotation, now = new Date()) => {
  const deadline = payBy(quotation.acceptedAt, quotation.eventDate);
  return deadline && deadline < now ? deadline : null;
};

export async function reopenQuote(quotation) {
  const fields = REOPENED();
  await Quotation.updateOne({ _id: quotation._id, status: 'accepted' }, fields);
  Object.assign(quotation, fields);
}

// Run on the quotation lists, so a lapsed quote shows as expired without the customer first
// trying to pay. Quotes with an order placed in time are left alone.
export async function reopenLapsedQuotes(quotations, now = new Date()) {
  const lapsed = quotations.filter(q => q.status === 'accepted' && paymentDeadlinePassed(q, now));
  if (!lapsed.length) return;
  const booked = new Set((await Order.find({
    quotationId: { $in: lapsed.map(q => q._id) },
    status: { $ne: 'cancelled' }
  }).distinct('quotationId')).map(String));
  await Promise.all(lapsed.filter(q => !booked.has(String(q._id))).map(reopenQuote));
}
