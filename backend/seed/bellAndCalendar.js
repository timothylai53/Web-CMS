import User from '../models/User.js';
import Quotation from '../models/Quotation.js';
import Order from '../models/Order.js';
import Notification from '../models/Notification.js';
import { dayKey } from '../utils/availability.js';

const DAY = 24 * 60 * 60 * 1000;
const ago = days => new Date(Date.now() - days * DAY);

// Dapur Mak Long takes two events a day and is closed on the first two free days
// from two weeks out, so the date picker on its packages has something to show
export const seedCalendar = async () => {
  const makLong = await User.findOne({ email: 'maklong@demo.caterflow.local' });
  const [orders, quotes] = await Promise.all([
    Order.find({ providerId: makLong._id }, 'eventDate'),
    Quotation.find({ providerId: makLong._id }, 'eventDate')
  ]);
  const busy = new Set([...orders, ...quotes].map(doc => dayKey(doc.eventDate)));
  const blockedDates = [];
  for (let days = 14; blockedDates.length < 2; days++) {
    const day = dayKey(new Date(Date.now() + days * DAY));
    if (!busy.has(day)) blockedDates.push(day);
  }
  await User.updateOne({ _id: makLong._id }, { maxEventsPerDay: 2, blockedDates });
};

// A few notifications in the bell for the main demo customer and for Dapur Mak Long
export const seedNotifications = async (customer) => {
  const [makLong, goldenDragon, rasaFusion, greenLeaf] = await Promise.all(
    ['maklong', 'goldendragon', 'rasafusion', 'greenleaf'].map(name => User.findOne({ email: `${name}@demo.caterflow.local` }))
  );
  const [pricedQuote, reviewDue, upcoming, newRequest] = await Promise.all([
    Quotation.findOne({ userId: customer._id, providerId: goldenDragon._id }),
    Order.findOne({ userId: customer._id, providerId: rasaFusion._id }),
    Order.findOne({ userId: customer._id, providerId: greenLeaf._id }),
    Quotation.findOne({ providerId: makLong._id, status: 'pending' }).sort({ createdAt: -1 })
  ]);

  await Notification.insertMany([
    {
      userId: customer._id, type: 'payment-received', read: true, createdAt: ago(20), link: '/orders', refId: upcoming._id,
      title: `Payment received for ${upcoming.orderNumber}`,
      body: `${greenLeaf.businessName} has confirmed your payment. Your receipt is in My orders.`
    },
    {
      userId: customer._id, type: 'order-status', createdAt: ago(8), link: '/orders', refId: reviewDue._id,
      title: `Your event with ${rasaFusion.businessName} is complete`,
      body: 'How did it go? You can leave a review in My orders.'
    },
    {
      userId: customer._id, type: 'quote-ready', createdAt: ago(2), link: '/quotations', refId: pricedQuote._id,
      title: `Your quote from ${goldenDragon.businessName} is ready`,
      body: `RM ${pricedQuote.quotedAmount.toLocaleString('en-MY', { minimumFractionDigits: 2 })} for ${pricedQuote.numberOfGuests} guests. Accept it within the week.`
    },
    {
      userId: makLong._id, type: 'quote-requested', createdAt: newRequest.createdAt, link: '/provider/quotations', refId: newRequest._id,
      title: 'New quote request',
      body: `${newRequest.customerName} · ${newRequest.numberOfGuests} guests`
    }
  ]);
};
