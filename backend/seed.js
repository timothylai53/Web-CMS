import mongoose from 'mongoose';
import dotenv from 'dotenv';
import User from './models/User.js';
import { Package, FoodItem } from './models/Menu.js';
import Quotation from './models/Quotation.js';
import Order from './models/Order.js';
import Review, { publicCustomerName } from './models/Review.js';
import Counter from './models/Counter.js';
import Message from './models/Message.js';
import Notification from './models/Notification.js';
import { DEMO_CATERERS, DEMO_CUSTOMERS, DEMO_PASSWORD, BASE_PROVIDER_EXTRAS } from './seed/demoData.js';
import { seedCustomerJourney } from './seed/customerJourney.js';
import { seedAdminQueue } from './seed/adminQueue.js';
import { orderPrice, seededValidUntil } from './seed/prices.js';
import { seedCalendar, seedNotifications } from './seed/bellAndCalendar.js';

dotenv.config();

const seedData = async () => {
  try {
    // Connect to MongoDB
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ Connected to MongoDB');

    // Clear existing data
    await User.deleteMany({});
    await Package.deleteMany({});
    await FoodItem.deleteMany({});
    await Quotation.deleteMany({});
    await Order.deleteMany({});
    await Review.deleteMany({});
    await Counter.deleteMany({});
    await Message.deleteMany({});
    await Notification.deleteMany({});
    console.log('🗑️  Cleared existing data');

    // Create super admin user
    const superadmin = new User({
      username: 'superadmin',
      email: 'superadmin@catering.com',
      password: 'superadmin123',
      fullName: 'System Administrator',
      phone: '012-3456789',
      address: 'Admin Office, KL',
      role: 'superadmin',
      isActive: true,
      approvalStatus: 'approved'
    });
    await superadmin.save();
    console.log('👤 Super Admin created (email: superadmin@catering.com, password: superadmin123)');

    // Create catering provider user (approved)
    const provider = new User({
      username: 'provider',
      email: 'provider@catering.com',
      password: 'provider123',
      fullName: 'John Caterer',
      phone: '012-9876543',
      address: '123 Catering Street, KL',
      role: 'cateringProvider',
      businessName: 'Delicious Catering Services',
      approvalStatus: 'approved',
      isActive: true
    });
    await provider.save();
    console.log('👤 Catering Provider created (email: provider@catering.com, password: provider123)');

    // Create sample customer
    const customer = new User({
      username: 'customer',
      email: 'customer@example.com',
      password: 'customer123',
      fullName: 'Jane Customer',
      phone: '012-1234567',
      address: '456 Customer Avenue, KL',
      role: 'customer',
      approvalStatus: 'approved',
      isActive: true
    });
    await customer.save();
    console.log('👤 Customer user created (email: customer@example.com, password: customer123)');

    const demo = await seedDemoData(provider);
    console.log(`🧪 Demo data for local use: ${demo.caterers} caterers, ${demo.packages} packages, ${demo.reviews} reviews (demo password: ${DEMO_PASSWORD})`);
    await seedCustomerJourney(customer);
    console.log('🧾 Sample orders, quotes and a message for customer@example.com');
    await seedCalendar();
    await seedNotifications(customer);
    console.log('🔔 Notifications for customer@example.com and Dapur Mak Long; two closed days on its calendar');
    await seedAdminQueue(DEMO_PASSWORD);
    console.log('📋 One caterer application and one name change waiting for the super admin');

    console.log('\n✨ Database seeded successfully!');
    console.log('\nYou can now login with:');
    console.log('Super Admin - email: superadmin@catering.com, password: superadmin123');
    console.log('Catering Provider - email: provider@catering.com, password: provider123');
    console.log('Customer - email: customer@example.com, password: customer123');
    
    process.exit(0);
  } catch (error) {
    console.error('❌ Error seeding database:', error);
    process.exit(1);
  }
};

// Creates a caterer's packages and foods; foods are offered in every package of that caterer
const createMenu = async (providerId, packages, foods) => {
  const created = [];
  for (const pkg of packages) {
    created.push(await Package.create({ ...pkg, providerId }));
  }
  for (const food of foods) {
    await FoodItem.create({ ...food, providerId, available: true, packageIds: created.map(p => p._id) });
  }
  return created;
};

const DAY = 24 * 60 * 60 * 1000;

const seedDemoData = async (baseProvider) => {
  const { packages: basePackages, foods: baseFoods, ...baseProfile } = BASE_PROVIDER_EXTRAS;
  Object.assign(baseProvider, baseProfile);
  await baseProvider.save();
  let packageCount = (await createMenu(baseProvider._id, basePackages, baseFoods)).length;

  const customers = [];
  for (const customer of DEMO_CUSTOMERS) {
    customers.push(await User.create({ ...customer, password: DEMO_PASSWORD, role: 'customer', address: 'Selangor', isActive: true }));
  }

  let reviewCount = 0;
  for (const [index, entry] of DEMO_CATERERS.entries()) {
    const caterer = await User.create({
      ...entry.user,
      password: DEMO_PASSWORD,
      role: 'cateringProvider',
      approvalStatus: 'approved',
      isActive: true,
      // Fictional account, so the bank transfer option has details to show
      bankName: 'Maybank',
      accountHolderName: entry.user.businessName,
      bankAccount: `5140 1200 ${String(3401 + index * 1111).padStart(4, '0')}`,
      createdAt: new Date(Date.now() - (300 - index * 40) * DAY)
    });
    const packages = await createMenu(caterer._id, entry.packages, entry.foods);
    packageCount += packages.length;

    // Each demo review belongs to a completed, paid order by a demo customer
    for (const [i, review] of entry.reviews.entries()) {
      const customer = customers[(index + i) % customers.length];
      const pkg = packages[i % packages.length];
      const guests = pkg.isLumpSumPackage ? pkg.minPax : Math.max(pkg.minPax || 1, 80);
      const eventDate = new Date(Date.now() - (12 + i * 17 + index * 5) * DAY);
      const order = await Order.create({
        userId: customer._id,
        providerId: caterer._id,
        packageId: pkg._id,
        packageName: pkg.name,
        packagePrice: pkg.price,
        numberOfPax: guests,
        eventDate,
        eventTime: '12:00',
        location: entry.user.address,
        customerName: customer.fullName,
        customerPhone: customer.phone,
        customerEmail: customer.email,
        ...orderPrice(pkg, guests),
        status: 'completed',
        paymentStatus: 'paid',
        paymentMethod: 'manual_transfer',
        deliveryStatus: 'delivered',
        // Booked two weeks before the event, so revenue lands in past weeks instead of today
        createdAt: new Date(eventDate.getTime() - 14 * DAY)
      });
      await Review.create({
        orderId: order._id,
        providerId: caterer._id,
        userId: customer._id,
        rating: review.rating,
        comment: review.comment,
        customerName: publicCustomerName(customer.fullName),
        createdAt: new Date(eventDate.getTime() + 2 * DAY)
      });
      reviewCount++;
    }

    await seedHistory(caterer, packages, customers, index);
    if (entry.liveWork) await seedLiveWork(caterer, packages, customers, entry);
  }

  return { caterers: DEMO_CATERERS.length, packages: packageCount, reviews: reviewCount };
};

// Older completed, paid orders spread over the last five months, so the admin's
// platform activity chart shows a history instead of only recent weeks
const seedHistory = async (caterer, packages, customers, index) => {
  for (let k = 0; k < 4; k++) {
    const customer = customers[(index + k + 1) % customers.length];
    const pkg = packages[(k + 1) % packages.length];
    const guests = pkg.isLumpSumPackage ? pkg.minPax : Math.max(pkg.minPax || 1, 60 + k * 20);
    const createdAt = new Date(Date.now() - (35 + k * 30 + index * 3) * DAY);
    const eventDate = new Date(createdAt.getTime() + 14 * DAY);
    await Order.create({
      userId: customer._id,
      providerId: caterer._id,
      packageId: pkg._id,
      packageName: pkg.name,
      packagePrice: pkg.price,
      numberOfPax: guests,
      eventDate,
      eventTime: '12:00',
      location: caterer.address,
      customerName: customer.fullName,
      customerPhone: customer.phone,
      customerEmail: customer.email,
      ...orderPrice(pkg, guests),
      status: 'completed',
      paymentStatus: 'paid',
      paymentMethod: 'manual_transfer',
      deliveryStatus: 'delivered',
      createdAt
    });
  }
};

// Open quote requests and upcoming orders, so a demo caterer's dashboard has work waiting
const seedLiveWork = async (caterer, packages, customers, entry) => {
  const customerFor = username => customers.find(c => c.username === username);
  const packageFor = name => packages.find(p => p.name === name);
  const daysFromNow = days => new Date(Date.now() + days * DAY);

  for (const q of entry.liveWork.quotations) {
    const customer = customerFor(q.customer);
    const pkg = packageFor(q.package);
    const created = daysFromNow(-q.bookedDaysAgo);
    await Quotation.create({
      userId: customer._id,
      providerId: caterer._id,
      packageId: pkg._id,
      customerName: customer.fullName,
      email: customer.email,
      phoneNumber: customer.phone,
      eventDate: daysFromNow(q.inDays),
      eventTime: q.eventTime,
      location: q.location,
      numberOfGuests: q.guests,
      eventType: q.eventType,
      selectedFoods: q.foods,
      selectedDrinks: q.drinks,
      selectedCakes: q.cakes,
      additionalRequests: q.notes,
      status: q.status || 'pending',
      quotedAmount: q.quotedAmount ?? null,
      validUntil: seededValidUntil(q.status, created, daysFromNow(q.inDays)),
      adminNotes: q.message || '',
      createdAt: created,
      updatedAt: created
    });
  }

  for (const o of entry.liveWork.orders) {
    const customer = customerFor(o.customer);
    const pkg = packageFor(o.package);
    const guests = pkg.isLumpSumPackage ? pkg.minPax : o.guests;
    await Order.create({
      userId: customer._id,
      providerId: caterer._id,
      packageId: pkg._id,
      packageName: pkg.name,
      packagePrice: pkg.price,
      numberOfPax: guests,
      eventDate: daysFromNow(o.inDays),
      eventTime: '12:00',
      location: entry.user.address,
      customerName: customer.fullName,
      customerPhone: customer.phone,
      customerEmail: customer.email,
      specialRequests: o.notes,
      ...orderPrice(pkg, guests),
      status: o.status,
      paymentStatus: o.paymentStatus,
      paymentMethod: 'manual_transfer',
      deliveryStatus: o.deliveryStatus || 'pending',
      createdAt: daysFromNow(-o.bookedDaysAgo)
    });
  }
};

seedData();
