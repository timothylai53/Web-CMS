import express from 'express';
import mongoose from 'mongoose';
import Review, { publicCustomerName } from '../models/Review.js';
import Order from '../models/Order.js';
import User from '../models/User.js';
import { authenticate } from '../middleware/auth.js';
import { sendError } from '../utils/errors.js';
import { notify } from '../services/notifications.js';

const router = express.Router();

// Create a review for one of my completed orders
router.post('/', authenticate, async (req, res) => {
  try {
    const { orderId } = req.body;
    const rating = req.body.rating;
    const comment = req.body.comment === undefined || req.body.comment === null ? '' : req.body.comment;

    if (!mongoose.Types.ObjectId.isValid(String(orderId || ''))) {
      return res.status(400).json({ message: 'Invalid order' });
    }
    if (typeof rating !== 'number' || !Number.isInteger(rating) || rating < 1 || rating > 5) {
      return res.status(400).json({ message: 'Rating must be a whole number from 1 to 5' });
    }
    if (typeof comment !== 'string' || comment.trim().length > 1000) {
      return res.status(400).json({ message: 'Comment cannot be longer than 1000 characters' });
    }

    const order = await Order.findById(orderId).select('userId providerId status');
    if (!order) {
      return res.status(404).json({ message: 'Order not found' });
    }
    if (String(order.userId) !== req.user.userId) {
      return res.status(403).json({ message: 'You can only review your own orders' });
    }
    if (order.status !== 'completed') {
      return res.status(400).json({ message: 'Only completed orders can be reviewed' });
    }
    if (await Review.exists({ orderId: order._id })) {
      return res.status(409).json({ message: 'You have already reviewed this order' });
    }

    const user = await User.findById(req.user.userId).select('fullName username');
    const review = await Review.create({
      orderId: order._id,
      providerId: order.providerId,
      userId: req.user.userId,
      rating,
      comment,
      customerName: publicCustomerName(user?.fullName || user?.username)
    });

    await notify(order.providerId, {
      type: 'review',
      title: `New ${rating}-star review from ${review.customerName}`,
      body: comment.trim().slice(0, 140),
      link: '/provider/reviews',
      refId: order._id
    });

    res.status(201).json({ message: 'Thanks for your review!', review });
  } catch (error) {
    sendError(res, error, { message: 'Failed to save review' });
  }
});

// My reviews (lets the Orders page show which orders are already reviewed)
router.get('/mine', authenticate, async (req, res) => {
  try {
    const reviews = await Review.find({ userId: req.user.userId })
      .select('orderId rating comment createdAt')
      .sort({ createdAt: -1 })
      .lean();
    res.json(reviews);
  } catch (error) {
    sendError(res, error, { message: 'Failed to load reviews' });
  }
});

export default router;
