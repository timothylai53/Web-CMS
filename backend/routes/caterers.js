import express from 'express';
import User from '../models/User.js';
import Order from '../models/Order.js';
import { Package } from '../models/Menu.js';
import Review from '../models/Review.js';
import { sendError, validateObjectId } from '../utils/errors.js';
import { publicCalendar, availabilityOnDay, AVAILABILITY_FIELDS } from '../services/availability.js';
import { isRealDay } from '../utils/availability.js';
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

// All visible caterers, newest first. With ?date=YYYY-MM-DD each one says whether it can take a
// booking that day (the calendar settings behind that stay private).
router.get('/', async (req, res) => {
  try {
    const date = isRealDay(req.query.date) ? req.query.date : null;
    const providers = await User.find(VISIBLE_PROVIDER_QUERY)
      .select(date ? `${PUBLIC_PROVIDER_FIELDS} ${AVAILABILITY_FIELDS}` : PUBLIC_PROVIDER_FIELDS)
      .sort({ createdAt: -1 })
      .lean();
    const summaries = await buildCatererSummaries(providers);
    if (date) {
      const open = await availabilityOnDay(providers, date);
      summaries.forEach(summary => { summary.availableOnDate = open.get(summary._id); });
    }
    res.json(summaries);
  } catch (error) {
    sendError(res, error, { message: 'Failed to load caterers' });
  }
});

// Live counts for the landing page
router.get('/stats', async (req, res) => {
  try {
    const ids = await visibleProviderIds();
    const [packages, completedOrders, reviews] = await Promise.all([
      Package.countDocuments({ providerId: { $in: ids } }),
      Order.countDocuments({ status: 'completed' }),
      Review.countDocuments({ providerId: { $in: ids } })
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

// The days a customer can pick for an event with this caterer
router.get('/:id/availability', async (req, res) => {
  try {
    const provider = await User.findOne({ _id: req.params.id, ...VISIBLE_PROVIDER_QUERY }).select(AVAILABILITY_FIELDS).lean();
    if (!provider) {
      return res.status(404).json({ message: 'Caterer not found' });
    }
    res.json(await publicCalendar(provider));
  } catch (error) {
    sendError(res, error, { message: 'Failed to load availability' });
  }
});

// Public reviews of one caterer, newest first, 10 per page
const REVIEWS_PER_PAGE = 10;
router.get('/:id/reviews', async (req, res) => {
  try {
    const visible = await User.exists({ _id: req.params.id, ...VISIBLE_PROVIDER_QUERY });
    if (!visible) {
      return res.status(404).json({ message: 'Caterer not found' });
    }
    const requested = Number.parseInt(req.query.page, 10);
    const filter = { providerId: req.params.id };
    const total = await Review.countDocuments(filter);
    const totalPages = Math.max(1, Math.ceil(total / REVIEWS_PER_PAGE));
    const page = Number.isInteger(requested) && requested >= 1 ? Math.min(requested, totalPages) : 1;
    const reviews = await Review.find(filter)
      .select('rating comment customerName createdAt')
      .sort({ createdAt: -1 })
      .skip((page - 1) * REVIEWS_PER_PAGE)
      .limit(REVIEWS_PER_PAGE)
      .lean();
    res.json({ reviews, page, totalPages, total });
  } catch (error) {
    sendError(res, error, { message: 'Failed to load reviews' });
  }
});

export default router;
