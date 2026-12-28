import express from 'express';
import Order from '../models/Order.js';
import { authenticate, isAdmin } from '../middleware/auth.js';
import { sendOrderCreatedEmails, sendOrderStatusEmail } from '../services/emailService.js';
import { computeOrderTotal, toCents, loadPayableQuotation } from '../services/pricing.js';
import { getStripe } from './payment.js';

const router = express.Router();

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

// Create order (from an accepted quotation)
router.post('/', authenticate, async (req, res) => {
  try {
    const userId = req.user.userId;
    const quotation = await loadPayableQuotation(req.body.quotationId, userId);

    // Price, pax, provider and package come from the quotation, not the browser
    const totalAmount = computeOrderTotal(quotation.quotedAmount);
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
      packageName: req.body.packageName || `Custom Quotation ${quotation.quotationId || ''}`.trim(),
      packagePrice: Number(quotation.quotedAmount) / (Number(quotation.numberOfGuests) || 1),
      numberOfPax: quotation.numberOfGuests,
      eventDate: req.body.eventDate,
      eventTime: req.body.eventTime,
      location: req.body.location,
      customerName: req.body.customerName,
      customerPhone: req.body.customerPhone,
      customerEmail: req.body.customerEmail,
      selectedFoods: req.body.selectedFoods || quotation.selectedFoods || [],
      selectedDrinks: req.body.selectedDrinks || quotation.selectedDrinks || [],
      selectedCakes: req.body.selectedCakes || quotation.selectedCakes || [],
      specialRequests: req.body.specialRequests || '',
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
    res.status(error.status || 500).json({ message: error.status ? error.message : 'Server error', error: error.message });
  }
});

// Get user's orders
router.get('/my-orders', authenticate, async (req, res) => {
  try {
    const orders = await Order.find({ userId: req.user.userId })
      .populate('packageId')
      .sort({ createdAt: -1 });
    res.json(orders);
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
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
    res.json(orders);
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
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
    res.status(500).json({ message: 'Server error', error: error.message });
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

    res.json({ message: 'Payment status checked', order });
  } catch (error) {
    console.error('Error verifying payment:', error);
    res.status(error.status || 500).json({ message: error.message, error: error.message });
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
    res.json({ message: 'Order cancelled', order });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

// Generic "update one field" handler for the provider status endpoints
const providerFieldUpdate = (field) => async (req, res) => {
  try {
    const order = await findProviderOrder(req, res);
    if (!order) return;

    order[field] = req.body[field];
    await order.save(); // runs schema enum validation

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
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

// Update order status (owning provider only)
router.put('/:id/status', authenticate, isAdmin, providerFieldUpdate('status'));

// Update payment status, e.g. after verifying a manual bank transfer (owning provider only)
router.put('/:id/payment', authenticate, isAdmin, providerFieldUpdate('paymentStatus'));

// Update delivery status (owning provider only)
router.put('/:id/delivery', authenticate, isAdmin, providerFieldUpdate('deliveryStatus'));

// Delete order (owning provider only)
router.delete('/:id', authenticate, isAdmin, async (req, res) => {
  try {
    const order = await findProviderOrder(req, res);
    if (!order) return;

    await order.deleteOne();
    res.json({ message: 'Order deleted' });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

export default router;
