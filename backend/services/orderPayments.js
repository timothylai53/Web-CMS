import Order from '../models/Order.js';
import { notify, money, eventDay } from './notifications.js';

// An online payment went through. Three paths can notice it (the Stripe webhook, the customer's
// success page, and the orders list re-checking pending payments); only the first one to get
// here marks it paid, so the caterer is told once.
export const markOnlinePaid = async (order) => {
  const updated = await Order.findOneAndUpdate(
    { _id: order._id, paymentStatus: 'pending' },
    { paymentStatus: 'paid' },
    { new: true }
  );
  if (!updated) return false;
  order.paymentStatus = 'paid';
  await notify(updated.providerId, {
    type: 'payment-received',
    title: `Payment received for ${updated.orderNumber}`,
    body: `${updated.customerName} paid ${money(updated.totalAmount)} online for ${eventDay(updated.eventDate)}.`,
    link: '/provider/orders',
    refId: updated._id
  });
  return true;
};
