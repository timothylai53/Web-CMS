import express from 'express';
import User from '../models/User.js';
import Order from '../models/Order.js';
import { Package } from '../models/Menu.js';
import mongoose from 'mongoose';
import { sendError, validateObjectId } from '../utils/errors.js';
import {
  VISIBLE_PROVIDER_QUERY,
  PUBLIC_PROVIDER_FIELDS,
  buildCatererSummaries,
  visibleProviderIds
} from '../services/caterers.js';

/**
 * Public caterer routes (no login needed) for the customer storefront.
 */
const router = express.Router();

router.param('id', validateObjectId);

// All visible caterers, newest first
router.get('/', async (req, res) => {
  try {
    const providers = await User.find(VISIBLE_PROVIDER_QUERY)
      .select(PUBLIC_PROVIDER_FIELDS)
      .sort({ createdAt: -1 })
      .lean();
    res.json(await buildCatererSummaries(providers));
  } catch (error) {
    sendError(res, error, { message: 'Failed to load caterers' });
  }
});

// Live counts for the landing page
router.get('/stats', async (req, res) => {
  try {
    const ids = await visibleProviderIds();
    const Review = mongoose.models.Review;
    const [packages, completedOrders, reviews] = await Promise.all([
      Package.countDocuments({ providerId: { $in: ids } }),
      Order.countDocuments({ status: 'completed' }),
      Review ? Review.countDocuments({ providerId: { $in: ids } }) : 0
    ]);
    res.json({ caterers: ids.length, packages, completedOrders, reviews });
  } catch (error) {
    sendError(res, error, { message: 'Failed to load stats' });
  }
});

// One caterer's public profile with packages
router.get('/:id', async (req, res) => {
  try {
    const provider = await User.findOne({ _id: req.params.id, ...VISIBLE_PROVIDER_QUERY })
      .select(PUBLIC_PROVIDER_FIELDS)
      .lean();
    if (!provider) {
      return res.status(404).json({ message: 'Caterer not found' });
    }
    const [summary] = await buildCatererSummaries([provider]);
    const packages = await Package.find({ providerId: provider._id }).sort({ createdAt: -1 }).lean();
    res.json({
      ...summary,
      aboutUs: provider.aboutUs || '',
      gallery: Array.isArray(provider.gallery) ? provider.gallery : [],
      packages
    });
  } catch (error) {
    sendError(res, error, { message: 'Failed to load caterer' });
  }
});

export default router;
