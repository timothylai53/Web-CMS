import express from 'express';
import Order from '../models/Order.js';
import User from '../models/User.js';
import { Package } from '../models/Menu.js';
import { authenticate, isAdmin } from '../middleware/auth.js';
import { sendOrderCreatedEmails, sendOrderStatusEmail } from '../services/emailService.js';
import { priceBreakdown, toCents, loadPayableQuotation } from '../services/pricing.js';
import { getStripe } from './payment.js';
import { sendError, validateObjectId } from '../utils/errors.js';
import { notify, money, eventDay } from '../services/notifications.js';

const router = express.Router();
router.param('id', validateObjectId);

const PAYMENT_METHODS = ['card', 'fpx', 'grabpay', 'manual_transfer'];

const sameId = (a, b) => Boolean(a) && Boolean(b) && String(a._id || a) === String(b._id || b);

// Loads an order that belongs to the logged-in provider, or sends 403/404
const findProviderOrder = async (req, res) => {
  const order = await Order.findById(req.params.id);
  if (!order) {
    res.status(404).json({ message: 'Order not found' });
    return null;
  }
  if (!sameId(order.providerId, req.user.userId)) {
    res.status(403).json({ message: 'You can only manage your own orders' });
    return null;
  }
  return order;
};

// Retrieves a Stripe PaymentIntent and checks it really is for this quotation, user and amount
const retrieveVerifiedPaymentIntent = async ({ paymentIntentId, quotationId, userId, totalAmount }) => {
  const stripe = getStripe();
  const paymentIntent = await stripe.paymentIntents.retrieve(paymentIntentId);

  const matches =
    paymentIntent.metadata?.quotationId === String(quotationId) &&
    paymentIntent.metadata?.userId === String(userId) &&
    paymentIntent.amount === toCents(totalAmount) &&
    paymentIntent.currency === 'myr';

  if (!matches) {
    const error = new Error('Payment does not match this order');
    error.status = 400;
    throw error;
  }
  return paymentIntent;
};

// FPX / GrabPay are confirmed after a redirect. If the customer never came back to the
// success page, re-check those pending payments with Stripe whenever orders are listed.
const syncPendingPayments = async (orders) => {
  const pending = orders.filter(o => o.paymentStatus === 'pending' && o.paymentIntentId);
  if (pending.length === 0) return;
  let stripe;
  try {
    stripe = getStripe();
  } catch {
    return; // Stripe not configured
  }
  await Promise.all(pending.map(async (order) => {
    try {
      const paymentIntent = await stripe.paymentIntents.retrieve(order.paymentIntentId);
      if (paymentIntent.status === 'succeeded' && paymentIntent.amount === toCents(order.totalAmount)) {
        order.paymentStatus = 'paid';
        await Order.updateOne({ _id: order._id }, { paymentStatus: 'paid' });
      }
    } catch (error) {
      console.warn('Could not sync payment for order', order.orderNumber, error.message);
    }
  }));
};

// Create order (from an accepted quotation)
router.post('/', authenticate, async (req, res) => {
  try {
    const userId = req.user.userId;
    const quotation = await loadPayableQuotation(req.body.quotationId, userId);

    // The event is what the caterer priced, so it always comes from the quotation;
    // only the contact details can be corrected at checkout
    const details = {
      eventDate: quotation.eventDate,
      eventTime: quotation.eventTime,
      location: quotation.location,
      customerName: req.body.customerName || quotation.customerName,
      customerPhone: req.body.customerPhone || quotation.phoneNumber,
      customerEmail: req.body.customerEmail || quotation.email
    };
    const missing = Object.keys(details).filter(key => !details[key] || !String(details[key]).trim());
    if (missing.length) {
      return res.status(400).json({ message: `Missing order details: ${missing.join(', ')}` });
    }
    if (Number.isNaN(new Date(details.eventDate).getTime())) {
      return res.status(400).json({ message: 'Invalid event date' });
    }

    // One active order per quotation (a cancelled order can be replaced)
    const existingOrder = await Order.findOne({ quotationId: quotation._id, status: { $ne: 'cancelled' } }).select('orderNumber');
    if (existingOrder) {
      return res.status(409).json({ message: `An order (${existingOrder.orderNumber}) already exists for this quotation` });
    }

    // Price, pax, provider and package come from the quotation, not the browser
    const { subtotal, serviceFee, deliveryFee, total: totalAmount } = priceBreakdown(quotation.quotedAmount);
    const paymentMethod = PAYMENT_METHODS.includes(req.body.paymentMethod) ? req.body.paymentMethod : 'card';

    let paymentStatus = 'pending';
    let paymentIntentId = null;

    if (paymentMethod === 'manual_transfer') {
      paymentStatus = 'pending_verification';
    } else {
      if (!req.body.paymentIntentId) {
        return res.status(400).json({ message: 'paymentIntentId is required for online payments' });
      }
      if (await Order.exists({ paymentIntentId: req.body.paymentIntentId })) {
        return res.status(409).json({ message: 'An order already exists for this payment' });
      }
      const paymentIntent = await retrieveVerifiedPaymentIntent({
        paymentIntentId: req.body.paymentIntentId,
        quotationId: quotation._id,
        userId,
        totalAmount
      });
      paymentIntentId = paymentIntent.id;
      if (paymentIntent.status === 'succeeded') paymentStatus = 'paid';
    }

    const order = new Order({
      userId,
      providerId: quotation.providerId,
      packageId: quotation.packageId || req.body.packageId,
      quotationId: quotation._id,
      isQuotationOrder: true,
      packageName: (await Package.findById(quotation.packageId).select('name'))?.name
        || `Custom Quotation ${quotation.quotationId || ''}`.trim(),
      packagePrice: Number(quotation.quotedAmount) / (Number(quotation.numberOfGuests) || 1),
      numberOfPax: quotation.numberOfGuests,
      ...details,
      selectedFoods: quotation.selectedFoods || [],
      selectedDrinks: quotation.selectedDrinks || [],
      selectedCakes: quotation.selectedCakes || [],
      specialRequests: typeof req.body.specialRequests === 'string' ? req.body.specialRequests : '',
      subtotal,
      serviceFee,
      deliveryFee,
      totalAmount,
      paymentStatus,
      paymentMethod,
      paymentIntentId
    });

    await order.save();

    const populatedOrder = await Order.findById(order._id)
      .populate('userId', 'username email')
      .populate('packageId')
      .populate('providerId', 'businessName email');

    await notify(order.providerId, {
      type: 'order-placed',
      title: `New order ${order.orderNumber}`,
      body: paymentMethod === 'manual_transfer'
        ? `${order.customerName} paid ${money(totalAmount)} by bank transfer. Check the bank transfer and mark it as paid.`
        : `${order.customerName} paid ${money(totalAmount)} online for ${eventDay(order.eventDate)}.`,
      link: '/provider/orders',
      refId: order._id
    });

    await sendOrderCreatedEmails({
      customerEmail: populatedOrder?.customerEmail || populatedOrder?.userId?.email,
      customerName: populatedOrder?.customerName || populatedOrder?.userId?.username,
      providerEmail: populatedOrder?.providerId?.email,
      providerName: populatedOrder?.providerId?.businessName,
      orderNumber: populatedOrder?.orderNumber,
      totalAmount: populatedOrder?.totalAmount,
      eventDate: populatedOrder?.eventDate
    });

    res.status(201).json({
      message: 'Order created successfully',
      order: populatedOrder
    });
  } catch (error) {
    console.error('Error creating order:', error);
    sendError(res, error);
  }
});

// Get user's orders
router.get('/my-orders', authenticate, async (req, res) => {
  try {
    const orders = await Order.find({ userId: req.user.userId })
      .populate('packageId')
      .populate('providerId', 'businessName logo')
      .sort({ createdAt: -1 });
    await syncPendingPayments(orders);
    res.json(orders);
  } catch (error) {
    sendError(res, error, { message: 'Server error', error: error.message });
  }
});

// Get all orders for the logged-in provider
router.get('/', authenticate, isAdmin, async (req, res) => {
  try {
    const orders = await Order.find({ providerId: req.user.userId })
      .populate('userId', 'username email phone')
      .populate('packageId')
      .populate('providerId', 'businessName email')
      .sort({ createdAt: -1 });
    await syncPendingPayments(orders);
    res.json(orders);
  } catch (error) {
    sendError(res, error, { message: 'Server error', error: error.message });
  }
});

// Get order by ID (customer who placed it, provider who owns it, or superadmin)
router.get('/:id', authenticate, async (req, res) => {
  try {
    const order = await Order.findById(req.params.id)
      .populate('userId', 'username email phone')
      .populate('packageId');

    if (!order) {
      return res.status(404).json({ message: 'Order not found' });
    }

    const isOwner = sameId(order.userId, req.user.userId);
    const isOwningProvider = req.user.role === 'cateringProvider' && sameId(order.providerId, req.user.userId);
    if (!isOwner && !isOwningProvider && req.user.role !== 'superadmin') {
      return res.status(403).json({ message: 'Not authorized' });
    }

    res.json(order);
  } catch (error) {
    sendError(res, error, { message: 'Server error', error: error.message });
  }
});

// Re-check an online payment with Stripe (used after FPX / GrabPay redirects)
router.post('/:id/verify-payment', authenticate, async (req, res) => {
  try {
    const order = await Order.findById(req.params.id);
    if (!order) {
      return res.status(404).json({ message: 'Order not found' });
    }
    if (!sameId(order.userId, req.user.userId)) {
      return res.status(403).json({ message: 'Not authorized' });
    }

    if (order.paymentStatus !== 'paid' && order.paymentIntentId) {
      const paymentIntent = await getStripe().paymentIntents.retrieve(order.paymentIntentId);
      if (paymentIntent.status === 'succeeded' && paymentIntent.amount === toCents(order.totalAmount)) {
        order.paymentStatus = 'paid';
        await order.save();
      }
    }

    // The caterer's name is shown on the receipt
    await order.populate('providerId', 'businessName');
    res.json({ message: 'Payment status checked', order });
  } catch (error) {
    console.error('Error verifying payment:', error);
    sendError(res, error);
  }
});

// Customer cancels their own order (only before the provider confirms it)
router.put('/:id/cancel', authenticate, async (req, res) => {
  try {
    const order = await Order.findById(req.params.id);
    if (!order) {
      return res.status(404).json({ message: 'Order not found' });
    }
    if (!sameId(order.userId, req.user.userId)) {
      return res.status(403).json({ message: 'Not authorized' });
    }
    if (order.status !== 'pending') {
      return res.status(400).json({ message: 'Only pending orders can be cancelled' });
    }

    order.status = 'cancelled';
    await order.save();
    await notify(order.providerId, {
      type: 'order-cancelled',
      title: `${order.customerName} cancelled order ${order.orderNumber}`,
      body: `The event on ${eventDay(order.eventDate)} is off, and the day is free again.`,
      link: '/provider/orders',
      refId: order._id
    });
    res.json({ message: 'Order cancelled', order });
  } catch (error) {
    sendError(res, error, { message: 'Server error', error: error.message });
  }
});

// A finished order stays finished: reopening a cancelled one could leave two active orders
// for one quotation, and a completed one may already be paid out and reviewed
const FINAL_STATUSES = ['completed', 'cancelled'];

// What the customer is told when the caterer moves their order on
const STATUS_TITLES = {
  confirmed: caterer => `${caterer} confirmed your order`,
  preparing: caterer => `${caterer} is preparing your order`,
  completed: caterer => `Your event with ${caterer} is complete`,
  cancelled: caterer => `${caterer} cancelled your order`
};

const notifyCustomer = async (order, field) => {
  const caterer = (await User.findById(order.providerId).select('businessName'))?.businessName || 'Your caterer';
  const common = { link: '/orders', refId: order._id };
  if (field === 'paymentStatus' && order.paymentStatus === 'paid') {
    await notify(order.userId, {
      ...common,
      type: 'payment-received',
      title: `Payment received for ${order.orderNumber}`,
      body: `${caterer} has confirmed your payment of ${money(order.totalAmount)}. Your receipt is in My orders.`
    });
  }
  if (field === 'status' && STATUS_TITLES[order.status]) {
    await notify(order.userId, {
      ...common,
      type: 'order-status',
      title: STATUS_TITLES[order.status](caterer),
      body: order.status === 'completed'
        ? 'How did it go? You can leave a review in My orders.'
        : `Order ${order.orderNumber} · ${eventDay(order.eventDate)}`
    });
  }
};

// Generic "update one field" handler for the provider status endpoints
const providerFieldUpdate = (field) => async (req, res) => {
  try {
    const order = await findProviderOrder(req, res);
    if (!order) return;

    if (field === 'status' && FINAL_STATUSES.includes(order.status) && req.body.status !== order.status) {
      return res.status(400).json({ message: `This order is ${order.status}, so its status can't change.` });
    }

    const previous = order[field];
    order[field] = req.body[field];
    await order.save(); // runs schema enum validation
    if (order[field] !== previous) await notifyCustomer(order, field);

    await order.populate([
      { path: 'userId', select: 'username email' },
      { path: 'packageId' }
    ]);

    await sendOrderStatusEmail({
      customerEmail: order?.customerEmail || order?.userId?.email,
      customerName: order?.customerName || order?.userId?.username,
      orderNumber: order?.orderNumber,
      [field]: order[field]
    });

    const labels = { status: 'Order status', paymentStatus: 'Payment status', deliveryStatus: 'Delivery status' };
    res.json({ message: `${labels[field]} updated`, order });
  } catch (error) {
    if (error.name === 'ValidationError') {
      return res.status(400).json({ message: `Invalid ${field}`, error: error.message });
    }
    sendError(res, error, { message: 'Server error', error: error.message });
  }
};

// Update order status (owning provider only)
router.put('/:id/status', authenticate, isAdmin, providerFieldUpdate('status'));

// Update payment status, e.g. after verifying a manual bank transfer (owning provider only)
router.put('/:id/payment', authenticate, isAdmin, providerFieldUpdate('paymentStatus'));

// Update delivery status (owning provider only)
router.put('/:id/delivery', authenticate, isAdmin, providerFieldUpdate('deliveryStatus'));

// Delete order (owning provider only). Orders with a payment on record (a transfer to check,
// paid or refunded) are kept, so the money trail never disappears.
router.delete('/:id', authenticate, isAdmin, async (req, res) => {
  try {
    const order = await findProviderOrder(req, res);
    if (!order) return;
    if (order.paymentStatus !== 'pending') {
      return res.status(400).json({
        message: "This order has a payment on record, so it can't be deleted. Cancel it instead if the event is off."
      });
    }

    await order.deleteOne();
    res.json({ message: 'Order deleted' });
  } catch (error) {
    sendError(res, error, { message: 'Server error', error: error.message });
  }
});

export default router;
