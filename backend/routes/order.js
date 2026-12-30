import express from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import Order from '../models/Order.js';
import User from '../models/User.js';
import { Package } from '../models/Menu.js';
import { authenticate, isAdmin } from '../middleware/auth.js';
import { sendOrderCreatedEmails, sendOrderStatusEmail } from '../services/emailService.js';
import { priceBreakdown, toCents, loadPayableQuotation } from '../services/pricing.js';
import { getStripe } from './payment.js';
import { sendError, validateObjectId } from '../utils/errors.js';
import { notify, money, eventDay } from '../services/notifications.js';
import { markOnlinePaid } from '../services/orderPayments.js';
import { paymentDeadlinePassed, reopenQuote } from '../services/quoteLapse.js';
import { AVAILABILITY_FIELDS, bookingDateProblem } from '../services/availability.js';
import { paymentMoveProblem, statusMoveProblem, existingOrderDecision, slipProblem, ONLINE_METHODS } from '../utils/orderRules.js';
import { dayKey, formatDay } from '../utils/availability.js';
import { extensionFor } from '../utils/uploads.js';

const router = express.Router();
router.param('id', validateObjectId);

// Bank transfer slips: photos or PDFs, saved under random names so links can't be guessed
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SLIPS_DIR = path.join(__dirname, '..', 'uploads', 'slips');
fs.mkdirSync(SLIPS_DIR, { recursive: true });
const SLIP_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
const SLIP_PATH = /^\/uploads\/slips\/(slip-[a-f0-9]{32}\.(?:jpg|png|webp|pdf))$/;
const slipUpload = multer({
  storage: multer.diskStorage({
    destination: SLIPS_DIR,
    filename: (req, file, cb) => cb(null, `slip-${crypto.randomBytes(16).toString('hex')}${extensionFor(file.mimetype)}`)
  }),
  fileFilter: (req, file, cb) => cb(null, SLIP_TYPES.includes(file.mimetype)),
  limits: { fileSize: 5 * 1024 * 1024 }
}).single('slip');

const receiveSlip = (req, res, next) => slipUpload(req, res, (error) => {
  if (!error) return next();
  res.status(400).json({
    message: error.code === 'LIMIT_FILE_SIZE' ? 'The slip must be 5 MB or smaller.' : "We couldn't read that file. Please try again."
  });
});

const removeSlipFile = (url) => {
  const name = SLIP_PATH.exec(url || '')?.[1];
  return name ? fs.promises.unlink(path.join(SLIPS_DIR, name)).catch(() => {}) : Promise.resolve();
};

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
        await markOnlinePaid(order);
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

    // A cancelled booking ends the quote: the customer asks for a new one
    if (await Order.exists({ quotationId: quotation._id, status: 'cancelled' })) {
      return res.status(400).json({ message: "This booking was cancelled, so the quote can't be paid again. Request a new quote from the caterer." });
    }

    // One active order per quotation (an online attempt that never went through, like a
    // declined card or a closed FPX page, makes way for a new one)
    const existingOrder = await Order.findOne({ quotationId: quotation._id, status: { $ne: 'cancelled' } });
    if (existingOrder) {
      const intent = existingOrderDecision(existingOrder, null) === 'replace'
        ? await getStripe().paymentIntents.retrieve(existingOrder.paymentIntentId)
        : null;
      const decision = existingOrderDecision(existingOrder, intent?.status);
      if (decision === 'paid') {
        await markOnlinePaid(existingOrder);
        return res.status(409).json({ message: `You've already paid for this quote: order ${existingOrder.orderNumber}.` });
      }
      if (decision === 'block') {
        return res.status(409).json({ message: `An order (${existingOrder.orderNumber}) already exists for this quotation` });
      }
      // Stop the old attempt being paid later, then start again
      if (intent.status !== 'canceled') {
        try {
          await getStripe().paymentIntents.cancel(intent.id);
        } catch {
          return res.status(409).json({ message: 'Your last payment is still going through. Check My orders in a minute.' });
        }
      }
      await existingOrder.deleteOne();
    }

    const provider = await User.findById(quotation.providerId).select(AVAILABILITY_FIELDS);
    const catererName = provider?.businessName || 'the caterer';

    const deadline = paymentDeadlinePassed(quotation);
    if (deadline) {
      await reopenQuote(quotation);
      return res.status(400).json({
        message: `The time to pay for this quote ran out on ${formatDay(dayKey(deadline))}. Ask ${catererName} to send it again.`
      });
    }

    // The caterer may have closed or filled the day since the quote was accepted
    const dateProblem = provider && await bookingDateProblem(provider, quotation.eventDate, { checkNotice: false });
    if (dateProblem) {
      return res.status(400).json({ message: dateProblem });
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
        : paymentStatus === 'paid'
          ? `${order.customerName} paid ${money(totalAmount)} online for ${eventDay(order.eventDate)}.`
          : `${order.customerName} is paying ${money(totalAmount)} online for ${eventDay(order.eventDate)}. You'll be told when it goes through.`,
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
        await markOnlinePaid(order);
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

const textOf = value => (typeof value === 'string' ? value.trim() : '');

// Cancels an order, by either side. Money already paid is now owed back.
const applyCancellation = (order, by, reason) => {
  order.status = 'cancelled';
  order.cancelledBy = by;
  order.cancellationReason = reason || null;
  order.cancelledAt = new Date();
  order.cancellationRequest = null;
  if (order.paymentStatus === 'paid') order.paymentStatus = 'refund_pending';
};

// Loads an order placed by the logged-in customer, or sends 403/404
const findCustomerOrder = async (req, res) => {
  const order = await Order.findById(req.params.id);
  if (!order) {
    res.status(404).json({ message: 'Order not found' });
    return null;
  }
  if (!sameId(order.userId, req.user.userId)) {
    res.status(403).json({ message: 'Not authorized' });
    return null;
  }
  return order;
};

const OPEN_AFTER_CONFIRMING = ['confirmed', 'preparing'];

// Customer cancels their own order (only before the provider confirms it)
router.put('/:id/cancel', authenticate, async (req, res) => {
  try {
    const order = await findCustomerOrder(req, res);
    if (!order) return;
    if (OPEN_AFTER_CONFIRMING.includes(order.status)) {
      return res.status(400).json({ message: 'This order is already confirmed. Use Request cancellation to ask the caterer to cancel it.' });
    }
    if (order.status !== 'pending') {
      return res.status(400).json({ message: 'Only pending orders can be cancelled' });
    }

    applyCancellation(order, 'customer', textOf(req.body?.reason));
    await order.save();
    const refund = order.paymentStatus === 'refund_pending' ? ` Send the refund of ${money(order.totalAmount)} from Orders.` : '';
    await notify(order.providerId, {
      type: 'order-cancelled',
      title: `${order.customerName} cancelled order ${order.orderNumber}`,
      body: `The event on ${eventDay(order.eventDate)} is off, and the day is free again.${refund}`,
      link: '/provider/orders',
      refId: order._id
    });
    res.json({ message: 'Order cancelled', order });
  } catch (error) {
    sendError(res, error, { message: 'Server error', error: error.message });
  }
});

// Customer attaches a photo or PDF of their bank transfer. A new slip replaces the old one, and a
// transfer the caterer found no money for goes back to be checked.
router.post('/:id/transfer-slip', authenticate, receiveSlip, async (req, res) => {
  const discard = () => (req.file ? fs.promises.unlink(req.file.path).catch(() => {}) : Promise.resolve());
  try {
    if (!req.file) {
      return res.status(400).json({ message: 'Send the slip as a photo (JPG, PNG or WebP) or a PDF.' });
    }
    const order = await findCustomerOrder(req, res);
    if (!order) return discard();
    const problem = slipProblem(order);
    if (problem) {
      await discard();
      return res.status(400).json({ message: problem });
    }

    const previous = order.transferSlip?.url;
    const recheck = order.paymentStatus === 'pending';
    order.transferSlip = { url: `/uploads/slips/${req.file.filename}`, uploadedAt: new Date() };
    order.paymentStatus = 'pending_verification';
    await order.save();
    await removeSlipFile(previous);

    await notify(order.providerId, {
      type: 'transfer-slip',
      title: `Transfer slip for ${order.orderNumber}`,
      body: `${order.customerName} ${previous ? 'sent a new' : 'attached a'} transfer slip for ${money(order.totalAmount)}${recheck ? ' and asks you to check again' : ''}. Match it against your bank before marking it paid.`,
      link: '/provider/orders?tab=payment',
      refId: order._id
    });
    res.json({ message: 'Transfer slip sent', order });
  } catch (error) {
    await discard();
    sendError(res, error, { message: 'Server error', error: error.message });
  }
});

// Customer asks the caterer to cancel a confirmed order
router.put('/:id/cancel-request', authenticate, async (req, res) => {
  try {
    const order = await findCustomerOrder(req, res);
    if (!order) return;
    if (!OPEN_AFTER_CONFIRMING.includes(order.status)) {
      return res.status(400).json({
        message: order.status === 'pending' ? 'This order is still pending, so you can cancel it yourself.' : 'This order can no longer be cancelled.'
      });
    }
    if (order.cancellationRequest) {
      return res.status(409).json({ message: "You've already asked to cancel this order." });
    }
    const reason = textOf(req.body?.reason);
    if (!reason) {
      return res.status(400).json({ message: 'Tell the caterer why you want to cancel.' });
    }

    order.cancellationRequest = { reason, requestedAt: new Date() };
    await order.save();
    await notify(order.providerId, {
      type: 'cancel-requested',
      title: `${order.customerName} asked to cancel ${order.orderNumber}`,
      body: `Reason: ${reason}. Cancel the order or decline the request in Orders.`,
      link: '/provider/orders',
      refId: order._id
    });
    res.json({ message: 'Cancellation requested', order });
  } catch (error) {
    sendError(res, error, { message: 'Server error', error: error.message });
  }
});

// Caterer turns down a cancellation request; the order goes ahead
router.put('/:id/cancel-request/decline', authenticate, isAdmin, async (req, res) => {
  try {
    const order = await findProviderOrder(req, res);
    if (!order) return;
    if (!order.cancellationRequest) {
      return res.status(400).json({ message: 'There is no cancellation request on this order.' });
    }

    order.cancellationRequest = null;
    await order.save();
    const caterer = (await User.findById(order.providerId).select('businessName'))?.businessName || 'Your caterer';
    const message = textOf(req.body?.message);
    await notify(order.userId, {
      type: 'cancel-declined',
      title: `${caterer} can't cancel your order`,
      body: `${message ? `"${message}" ` : ''}Order ${order.orderNumber} goes ahead. Message them if you'd like to talk it over.`,
      link: '/orders',
      refId: order._id
    });
    res.json({ message: 'Cancellation request declined', order });
  } catch (error) {
    sendError(res, error, { message: 'Server error', error: error.message });
  }
});

// Caterer sends back the money for a cancelled order. Online payments are refunded through
// Stripe; for a bank transfer the caterer returns it themselves and confirms here.
router.put('/:id/refund', authenticate, isAdmin, async (req, res) => {
  try {
    const order = await findProviderOrder(req, res);
    if (!order) return;
    if (order.paymentStatus !== 'refund_pending') {
      return res.status(400).json({ message: "There's no refund due on this order." });
    }

    const online = ONLINE_METHODS.includes(order.paymentMethod) && order.paymentIntentId;
    if (online) {
      await getStripe().refunds.create({ payment_intent: order.paymentIntentId });
    }
    order.paymentStatus = 'refunded';
    order.refundedAt = new Date();
    await order.save();

    const caterer = (await User.findById(order.providerId).select('businessName'))?.businessName || 'Your caterer';
    await notify(order.userId, {
      type: 'refund-sent',
      title: `Refund sent for ${order.orderNumber}`,
      body: online
        ? `${money(order.totalAmount)} is on its way back to how you paid. Banks can take 5 to 10 working days.`
        : `${caterer} has sent back ${money(order.totalAmount)}. Check your bank account.`,
      link: '/orders',
      refId: order._id
    });
    res.json({ message: 'Refund marked as sent', order });
  } catch (error) {
    sendError(res, error, { message: 'Server error', error: error.message });
  }
});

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
    const refund = order.paymentStatus === 'refund_pending' ? ` A refund of ${money(order.totalAmount)} is on its way.` : '';
    const bodies = {
      completed: 'How did it go? You can leave a review in My orders.',
      cancelled: `Reason: ${order.cancellationReason}.${refund}`
    };
    await notify(order.userId, {
      ...common,
      type: 'order-status',
      title: STATUS_TITLES[order.status](caterer),
      body: bodies[order.status] || `Order ${order.orderNumber} · ${eventDay(order.eventDate)}`
    });
  }
};

// Generic "update one field" handler for the provider status endpoints
const providerFieldUpdate = (field) => async (req, res) => {
  try {
    const order = await findProviderOrder(req, res);
    if (!order) return;

    // Completed and cancelled are final, completing needs the payment and the event day,
    // and payments only move along the allowed steps (utils/orderRules.js)
    const next = req.body[field];
    const problem = field === 'status' ? statusMoveProblem(order, next)
      : field === 'paymentStatus' ? paymentMoveProblem(order, next)
        : null;
    if (problem) {
      return res.status(400).json({ message: problem });
    }

    const previous = order[field];
    if (field === 'status' && next === 'cancelled' && previous !== 'cancelled') {
      const reason = textOf(req.body.reason);
      if (!reason) {
        return res.status(400).json({ message: "Tell the customer why you're cancelling." });
      }
      applyCancellation(order, 'caterer', reason);
    } else {
      order[field] = next;
    }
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
