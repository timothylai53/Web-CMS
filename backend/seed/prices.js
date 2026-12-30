import { priceBreakdown } from '../services/pricing.js';
import { quoteValidUntil } from '../utils/quoteExpiry.js';

// A seeded order costs what a real one would: the package price plus the service fee and delivery
export const orderPrice = (pkg, guests) => {
  const { subtotal, serviceFee, deliveryFee, total } = priceBreakdown(pkg.isLumpSumPackage ? pkg.price : pkg.price * guests);
  return { subtotal, serviceFee, deliveryFee, totalAmount: total };
};

// A seeded priced quote expires a week after it was sent, like a real one
export const seededValidUntil = (status, sentAt, eventDate) =>
  ['quoted', 'quotedEdited'].includes(status) ? quoteValidUntil(sentAt, eventDate) : null;
