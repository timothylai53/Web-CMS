import Quotation from '../models/Quotation.js';

/**
 * Pricing Service
 * Purpose: Single source of truth for what a customer has to pay.
 * Must match the breakdown shown on the Checkout page
 * (subtotal + 5% service fee + RM 50 delivery fee).
 */

export const SERVICE_FEE_RATE = 0.05;
export const DELIVERY_FEE = 50;

const round2 = (value) => Math.round(value * 100) / 100;

// The lines of the receipt: the quoted amount, the service fee and delivery
export const priceBreakdown = (quotedAmount) => {
  const subtotal = round2(Number(quotedAmount) || 0);
  const serviceFee = round2(subtotal * SERVICE_FEE_RATE);
  return { subtotal, serviceFee, deliveryFee: DELIVERY_FEE, total: round2(subtotal + serviceFee + DELIVERY_FEE) };
};

export const computeOrderTotal = (quotedAmount) => priceBreakdown(quotedAmount).total;

export const toCents = (amount) => Math.round(Number(amount) * 100);

/**
 * Loads a quotation the given customer is allowed to pay for.
 * Throws an Error with a `status` property when it is not payable.
 */
export const loadPayableQuotation = async (quotationId, userId) => {
  const fail = (status, message) => {
    const error = new Error(message);
    error.status = status;
    return error;
  };

  if (!quotationId) throw fail(400, 'quotationId is required');

  const quotation = await Quotation.findById(quotationId);
  if (!quotation) throw fail(404, 'Quotation not found');
  if (quotation.userId.toString() !== userId) throw fail(403, 'Not authorized to pay for this quotation');
  if (quotation.status !== 'accepted') throw fail(400, 'Quotation must be accepted before payment');
  if (!(Number(quotation.quotedAmount) > 0)) throw fail(400, 'Quotation has no quoted amount');

  return quotation;
};
