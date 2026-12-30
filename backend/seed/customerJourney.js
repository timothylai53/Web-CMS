import User from '../models/User.js';
import { Package } from '../models/Menu.js';
import Quotation from '../models/Quotation.js';
import Order from '../models/Order.js';
import Review, { publicCustomerName } from '../models/Review.js';
import Message from '../models/Message.js';
import { orderPrice, seededValidUntil } from './prices.js';

const DAY = 24 * 60 * 60 * 1000;
const daysFromNow = days => new Date(Date.now() + days * DAY);

// A short history for the main demo customer (customer@example.com), so signing in as them
// shows every stage: a reviewed order, one waiting for a review, an upcoming event,
// a quote to accept, a request the caterer hasn't priced yet, and an unread message.
export const seedCustomerJourney = async (customer) => {
  const caterer = email => User.findOne({ email });
  const pkg = (providerId, name) => Package.findOne({ providerId, name });
  const [makLong, rasaFusion, greenLeaf, goldenDragon, spiceRoute] = await Promise.all([
    caterer('maklong@demo.caterflow.local'),
    caterer('rasafusion@demo.caterflow.local'),
    caterer('greenleaf@demo.caterflow.local'),
    caterer('goldendragon@demo.caterflow.local'),
    caterer('spiceroute@demo.caterflow.local')
  ]);

  const contact = {
    customerName: customer.fullName,
    customerPhone: customer.phone,
    customerEmail: customer.email
  };
  const order = async (provider, packageName, { guests, inDays, status, paymentStatus, deliveryStatus, notes = '' }) => {
    const p = await pkg(provider._id, packageName);
    const eventDate = daysFromNow(inDays);
    return Order.create({
      userId: customer._id,
      providerId: provider._id,
      packageId: p._id,
      packageName: p.name,
      packagePrice: p.price,
      numberOfPax: guests,
      eventDate,
      eventTime: '12:00',
      location: customer.address,
      ...contact,
      specialRequests: notes,
      ...orderPrice(p, guests),
      status,
      paymentStatus,
      paymentMethod: 'manual_transfer',
      deliveryStatus,
      createdAt: new Date(eventDate.getTime() - 14 * DAY)
    });
  };

  // 1. A past kenduri, already reviewed
  const reviewed = await order(makLong, 'Kenduri Klasik', {
    guests: 200, inDays: -38, status: 'completed', paymentStatus: 'paid', deliveryStatus: 'delivered'
  });
  await Review.create({
    orderId: reviewed._id,
    providerId: makLong._id,
    userId: customer._id,
    rating: 5,
    comment: 'The rendang was the star of the day and the team cleared up quickly. Booking again for Raya.',
    customerName: publicCustomerName(customer.fullName),
    createdAt: daysFromNow(-36)
  });

  // 2. A recent birthday party, waiting for a review
  await order(rasaFusion, 'Birthday Party Set', {
    guests: 40, inDays: -9, status: 'completed', paymentStatus: 'paid', deliveryStatus: 'delivered'
  });

  // 3. An upcoming office event, confirmed and paid
  await order(greenLeaf, 'Wellness Buffet', {
    guests: 60, inDays: 12, status: 'confirmed', paymentStatus: 'paid', deliveryStatus: 'pending',
    notes: 'Two vegan guests, please label the dishes.'
  });

  const quote = async (provider, packageName, fields) => {
    const p = await pkg(provider._id, packageName);
    const created = daysFromNow(-fields.bookedDaysAgo);
    return Quotation.create({
      userId: customer._id,
      providerId: provider._id,
      packageId: p._id,
      customerName: customer.fullName,
      email: customer.email,
      phoneNumber: customer.phone,
      eventDate: daysFromNow(fields.inDays),
      eventTime: fields.eventTime,
      location: fields.location,
      numberOfGuests: fields.guests,
      eventType: fields.eventType,
      selectedFoods: fields.foods,
      selectedDrinks: fields.drinks,
      selectedCakes: [],
      additionalRequests: fields.notes,
      status: fields.status,
      quotedAmount: fields.quotedAmount ?? null,
      validUntil: seededValidUntil(fields.status, created, daysFromNow(fields.inDays)),
      adminNotes: fields.message || '',
      createdAt: created,
      updatedAt: created
    });
  };

  // 4. A priced quote for the customer to accept
  await quote(goldenDragon, 'Dim Sum Party Platter', {
    bookedDaysAgo: 2, inDays: 21, guests: 80, eventType: 'Product launch', eventTime: '15:00',
    location: 'Level 3, Menara Hartamas, Kuala Lumpur',
    foods: ['Steamed Chicken Dumplings', 'Yang Chow Fried Rice', 'Sweet & Sour Chicken'],
    drinks: ['Chinese Tea'], notes: 'Finger-food style please, guests will be standing.',
    status: 'quoted', quotedAmount: 2350,
    message: 'Includes two servers and standing-table setup for 80 guests.'
  });

  // 5. A request the caterer hasn't priced yet
  await quote(spiceRoute, 'Deepavali Open House', {
    bookedDaysAgo: 1, inDays: 40, guests: 150, eventType: 'Open house', eventTime: '11:00',
    location: customer.address,
    foods: ['Chicken Dum Biryani', 'Mutton Varuval', 'Dhal Curry'],
    drinks: [], notes: 'Open house from 11am to 5pm, guests arrive in waves.',
    status: 'pending'
  });

  // 6. An unread message about the priced quote
  await Message.create({
    sender: goldenDragon._id,
    receiver: customer._id,
    message: 'Hi Jane, your quote for the product launch is ready. Happy to swap any dish if you need.',
    read: false
  });
};
