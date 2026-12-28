import express from 'express';
import User from '../models/User.js';
import { authenticate, isSuperAdmin } from '../middleware/auth.js';
import { PRIVATE_FIELDS } from '../models/User.js';
import { sendError, validateObjectId } from '../utils/errors.js';
import { getSystemConfig, updateSystemConfig } from '../models/SystemConfig.js';
import LoginLog from '../models/LoginLog.js';
import Order from '../models/Order.js';
import Quotation from '../models/Quotation.js';
import Review from '../models/Review.js';

/**
 * Super Admin Routes
 * Purpose: System administration endpoints
 * Role: superadmin only
 * Functions:
 *  - Approve/reject catering provider applications
 *  - Manage all user accounts (activate/deactivate)
 *  - View system statistics
 *  - Manage system configuration
 */

const router = express.Router();
router.param('id', validateObjectId);

// Get all pending catering provider applications
router.get('/providers/pending', authenticate, isSuperAdmin, async (req, res) => {
  try {
    const pendingProviders = await User.find({ 
      role: 'cateringProvider',
      approvalStatus: 'pending'
    }).select(PRIVATE_FIELDS).sort({ createdAt: -1 });
    
    res.json(pendingProviders);
  } catch (error) {
    sendError(res, error, { message: 'Server error', error: error.message });
  }
});

// Get approved catering providers (public for customers)
router.get('/providers/approved', authenticate, async (req, res) => {
  try {
    const providers = await User.find({ 
      role: 'cateringProvider',
      approvalStatus: 'approved',
      isActive: true
    })
    .select(PRIVATE_FIELDS + ' -licenseDocument -businessRegistration -foodLicense -bankStatement -halalCertificate -gallery')
    .lean()
    .sort({ businessName: 1 });
    
    res.json(providers);
  } catch (error) {
    console.error('Error fetching approved providers:', error);
    sendError(res, error, { message: 'Server error', error: error.message });
  }
});

// Get all catering providers (approved, pending, rejected)
router.get('/providers', authenticate, isSuperAdmin, async (req, res) => {
  try {
    const providers = await User.find({ 
      role: 'cateringProvider'
    }).select(PRIVATE_FIELDS).sort({ createdAt: -1 });
    
    res.json(providers);
  } catch (error) {
    sendError(res, error, { message: 'Server error', error: error.message });
  }
});

// Approve catering provider application
router.put('/providers/:id/approve', authenticate, isSuperAdmin, async (req, res) => {
  try {
    const user = await User.findById(req.params.id);
    
    if (!user || user.role !== 'cateringProvider') {
      return res.status(404).json({ message: 'Catering provider not found' });
    }

    user.approvalStatus = 'approved';
    user.isActive = true;
    user.rejectionReason = '';
    await user.save();

    res.json({ 
      message: 'Catering provider approved successfully',
      user: {
        _id: user._id,
        username: user.username,
        email: user.email,
        businessName: user.businessName,
        approvalStatus: user.approvalStatus
      }
    });
  } catch (error) {
    sendError(res, error, { message: 'Server error', error: error.message });
  }
});

// Reject catering provider application
router.put('/providers/:id/reject', authenticate, isSuperAdmin, async (req, res) => {
  try {
    const { reason } = req.body;
    const user = await User.findById(req.params.id);
    
    if (!user || user.role !== 'cateringProvider') {
      return res.status(404).json({ message: 'Catering provider not found' });
    }

    user.approvalStatus = 'rejected';
    user.rejectionReason = reason || 'Application does not meet requirements';
    await user.save();

    res.json({ 
      message: 'Catering provider application rejected',
      user: {
        _id: user._id,
        username: user.username,
        email: user.email,
        businessName: user.businessName,
        approvalStatus: user.approvalStatus,
        rejectionReason: user.rejectionReason
      }
    });
  } catch (error) {
    sendError(res, error, { message: 'Server error', error: error.message });
  }
});

// Get all customers
router.get('/customers', authenticate, isSuperAdmin, async (req, res) => {
  try {
    const customers = await User.find({ 
      role: 'customer'
    }).select(PRIVATE_FIELDS).sort({ createdAt: -1 });
    
    res.json(customers);
  } catch (error) {
    sendError(res, error, { message: 'Server error', error: error.message });
  }
});

// Get all users (customers + providers)
router.get('/users', authenticate, isSuperAdmin, async (req, res) => {
  try {
    const users = await User.find({ 
      role: { $in: ['customer', 'cateringProvider'] }
    }).select(PRIVATE_FIELDS).sort({ createdAt: -1 });
    
    res.json(users);
  } catch (error) {
    sendError(res, error, { message: 'Server error', error: error.message });
  }
});

// Get user details by ID
router.get('/users/:id', authenticate, isSuperAdmin, async (req, res) => {
  try {
    const user = await User.findById(req.params.id).select(PRIVATE_FIELDS);
    
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    res.json(user);
  } catch (error) {
    sendError(res, error, { message: 'Server error', error: error.message });
  }
});

// Toggle user active status
router.put('/users/:id/toggle-status', authenticate, isSuperAdmin, async (req, res) => {
  try {
    const user = await User.findById(req.params.id);
    
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    if (user.role === 'superadmin') {
      return res.status(403).json({ message: 'Cannot modify super admin accounts' });
    }

    user.isActive = !user.isActive;
    await user.save();

    res.json({ 
      message: `User ${user.isActive ? 'activated' : 'deactivated'} successfully`,
      user: {
        _id: user._id,
        username: user.username,
        email: user.email,
        isActive: user.isActive
      }
    });
  } catch (error) {
    sendError(res, error, { message: 'Server error', error: error.message });
  }
});

// Get system statistics
// Pending profile changes submitted by an approved provider
// (business name, bank account, re-uploaded compliance documents)
const PENDING_CHANGE_FIELDS = {
  businessName: { flag: 'businessNamePending', pending: 'pendingBusinessName' },
  bankAccount: { flag: 'bankAccountPending', pending: 'pendingBankAccount' },
  businessRegistration: { flag: 'businessRegistrationPending', pending: 'pendingBusinessRegistration' },
  foodLicense: { flag: 'foodLicensePending', pending: 'pendingFoodLicense' },
  bankStatement: { flag: 'bankStatementPending', pending: 'pendingBankStatement' },
  halalCertificate: { flag: 'halalCertificatePending', pending: 'pendingHalalCertificate' }
};

// An approved caterer with at least one profile change waiting for review
const hasPendingChange = () => ({
  $or: Object.values(PENDING_CHANGE_FIELDS).map(({ flag }) => ({ [flag]: true }))
});

// Platform value counts paid orders only, and never an order that was cancelled after payment
const PAID_VALUE = { paymentStatus: 'paid', status: { $ne: 'cancelled' } };
const isPaidValue = { $and: [{ $eq: ['$paymentStatus', 'paid'] }, { $ne: ['$status', 'cancelled'] }] };

router.get('/statistics', authenticate, isSuperAdmin, async (req, res) => {
  try {
    const totalCustomers = await User.countDocuments({ role: 'customer' });
    const totalProviders = await User.countDocuments({ role: 'cateringProvider', approvalStatus: 'approved' });
    const pendingProviders = await User.countDocuments({ role: 'cateringProvider', approvalStatus: 'pending' });
    const activeUsers = await User.countDocuments({ isActive: true, role: { $ne: 'superadmin' } });
    const pendingChangeRequests = await User.countDocuments({
      role: 'cateringProvider', approvalStatus: 'approved', ...hasPendingChange()
    });
    const now = new Date();
    const [paidThisMonth] = await Order.aggregate([
      { $match: { ...PAID_VALUE, createdAt: { $gte: new Date(now.getFullYear(), now.getMonth(), 1) } } },
      { $group: { _id: null, total: { $sum: '$totalAmount' } } }
    ]);

    res.json({
      totalCustomers,
      totalProviders,
      pendingProviders,
      activeUsers,
      pendingChangeRequests,
      paidValueThisMonth: paidThisMonth?.total || 0,
      totalUsers: await User.countDocuments({ role: { $in: ['customer', 'cateringProvider'] } })
    });
  } catch (error) {
    sendError(res, error, { message: 'Server error', error: error.message });
  }
});

// Approve or reject pending changes. Body: { fields?: ['businessName', ...] } (default: all pending)
const resolvePendingChanges = (approve) => async (req, res) => {
  try {
    const user = await User.findById(req.params.id);
    if (!user || user.role !== 'cateringProvider') {
      return res.status(404).json({ message: 'Catering provider not found' });
    }

    const requested = Array.isArray(req.body?.fields) && req.body.fields.length
      ? req.body.fields.filter(field => PENDING_CHANGE_FIELDS[field])
      : Object.keys(PENDING_CHANGE_FIELDS);

    const resolved = [];
    for (const field of requested) {
      const { flag, pending } = PENDING_CHANGE_FIELDS[field];
      if (!user[flag]) continue;
      if (approve && user[pending]) {
        user[field] = user[pending];
      }
      user[flag] = false;
      user[pending] = null;
      resolved.push(field);
    }

    if (resolved.length === 0) {
      return res.status(400).json({ message: 'No pending changes to review' });
    }

    await user.save();
    res.json({
      message: `${resolved.length} change(s) ${approve ? 'approved' : 'rejected'}`,
      resolved
    });
  } catch (error) {
    sendError(res, error, { message: 'Server error', error: error.message });
  }
};

router.put('/providers/:id/pending-changes/approve', authenticate, isSuperAdmin, resolvePendingChanges(true));
router.put('/providers/:id/pending-changes/reject', authenticate, isSuperAdmin, resolvePendingChanges(false));

// System configuration (persisted in MongoDB)
router.get('/config', authenticate, isSuperAdmin, async (req, res) => {
  try {
    const { maintenanceMode, registrationEnabled, providerRegistrationEnabled } = await getSystemConfig();
    res.json({ maintenanceMode, registrationEnabled, providerRegistrationEnabled });
  } catch (error) {
    sendError(res, error, { message: 'Server error', error: error.message });
  }
});

router.put('/config', authenticate, isSuperAdmin, async (req, res) => {
  try {
    const { maintenanceMode, registrationEnabled, providerRegistrationEnabled } = await updateSystemConfig(req.body);
    res.json({ message: 'Configuration updated', config: { maintenanceMode, registrationEnabled, providerRegistrationEnabled } });
  } catch (error) {
    sendError(res, error, { message: 'Server error', error: error.message });
  }
});

// Recent login attempts (System Logs)
router.get('/logs', authenticate, isSuperAdmin, async (req, res) => {
  try {
    const limit = Math.min(Number(req.query.limit) || 100, 500);
    const logs = await LoginLog.find().sort({ createdAt: -1 }).limit(limit).lean();
    res.json(logs);
  } catch (error) {
    sendError(res, error, { message: 'Server error', error: error.message });
  }
});

// Housekeeping: remove expired password-reset tokens and login logs older than 30 days
router.post('/maintenance/cleanup', authenticate, isSuperAdmin, async (req, res) => {
  try {
    const tokens = await User.updateMany(
      { resetPasswordExpiresAt: { $lt: new Date() } },
      { $set: { resetPasswordTokenHash: null, resetPasswordExpiresAt: null } }
    );
    const logs = await LoginLog.deleteMany({ createdAt: { $lt: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) } });
    res.json({
      message: 'Cleanup complete',
      expiredResetTokensCleared: tokens.modifiedCount,
      oldLogsDeleted: logs.deletedCount
    });
  } catch (error) {
    sendError(res, error, { message: 'Server error', error: error.message });
  }
});

// Platform activity across every caterer: paid value, orders, reviews (read-only)
const ACTIVITY_RANGES = { '30d': 30, '90d': 90, '12m': 365 };
// Months are bucketed in the server's own time zone, like the rest of the app's dates
const TIME_ZONE = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
const round2 = value => Math.round(value * 100) / 100;
const monthKey = date => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
const catererLookup = [
  { $lookup: { from: 'users', localField: 'providerId', foreignField: '_id', as: 'caterer' } },
  { $set: { caterer: { $first: '$caterer' } } }
];

router.get('/activity', authenticate, isSuperAdmin, async (req, res) => {
  try {
    const range = req.query.range || '30d';
    if (!ACTIVITY_RANGES[range]) {
      return res.status(400).json({ message: 'range must be 30d, 90d or 12m' });
    }
    const since = new Date(Date.now() - ACTIVITY_RANGES[range] * 24 * 60 * 60 * 1000);
    const now = new Date();
    const firstMonth = new Date(now.getFullYear(), now.getMonth() - 5, 1);
    const inRange = { createdAt: { $gte: since } };

    const [paidTotals, orders, quotations, reviewTotals, monthlyRows, byStatus, topCaterers, recentOrders, recentReviews] = await Promise.all([
      Order.aggregate([
        { $match: { ...PAID_VALUE, ...inRange } },
        { $group: { _id: null, paidValue: { $sum: '$totalAmount' }, paidOrders: { $sum: 1 } } }
      ]),
      Order.countDocuments(inRange),
      Quotation.countDocuments(inRange),
      Review.aggregate([
        { $match: inRange },
        { $group: { _id: null, reviews: { $sum: 1 }, averageRating: { $avg: '$rating' } } }
      ]),
      Order.aggregate([
        { $match: { ...PAID_VALUE, createdAt: { $gte: firstMonth } } },
        { $group: {
          _id: { $dateToString: { format: '%Y-%m', date: '$createdAt', timezone: TIME_ZONE } },
          paidValue: { $sum: '$totalAmount' },
          paidOrders: { $sum: 1 }
        } }
      ]),
      Order.aggregate([
        { $match: inRange },
        { $group: { _id: '$status', count: { $sum: 1 } } },
        { $sort: { count: -1, _id: 1 } }
      ]),
      Order.aggregate([
        { $match: { ...PAID_VALUE, ...inRange } },
        { $group: { _id: '$providerId', paidValue: { $sum: '$totalAmount' }, paidOrders: { $sum: 1 } } },
        { $sort: { paidValue: -1 } },
        { $limit: 5 },
        { $set: { providerId: '$_id' } },
        ...catererLookup
      ]),
      Order.aggregate([
        { $sort: { createdAt: -1 } },
        { $limit: 8 },
        ...catererLookup
      ]),
      Review.aggregate([
        { $sort: { createdAt: -1 } },
        { $limit: 6 },
        ...catererLookup
      ])
    ]);

    const totals = paidTotals[0] || { paidValue: 0, paidOrders: 0 };
    const reviewSummary = reviewTotals[0] || { reviews: 0, averageRating: 0 };
    const byMonth = new Map(monthlyRows.map(row => [row._id, row]));
    const monthly = Array.from({ length: 6 }, (_, i) => {
      const month = monthKey(new Date(now.getFullYear(), now.getMonth() - 5 + i, 1));
      const row = byMonth.get(month);
      return { month, paidValue: row?.paidValue || 0, paidOrders: row?.paidOrders || 0 };
    });

    res.json({
      range,
      since,
      totals: {
        paidValue: totals.paidValue,
        paidOrders: totals.paidOrders,
        orders,
        averageOrder: totals.paidOrders ? round2(totals.paidValue / totals.paidOrders) : 0,
        quotations,
        reviews: reviewSummary.reviews,
        averageRating: reviewSummary.reviews ? Math.round(reviewSummary.averageRating * 10) / 10 : 0
      },
      monthly,
      byStatus: byStatus.map(row => ({ status: row._id, count: row.count })),
      topCaterers: topCaterers.map(row => ({
        id: String(row._id),
        businessName: row.caterer?.businessName || 'Deleted caterer',
        logo: row.caterer?.logo || '',
        paidValue: row.paidValue,
        paidOrders: row.paidOrders
      })),
      // Customer name only: phone and email stay with the caterer handling the order
      recentOrders: recentOrders.map(order => ({
        id: String(order._id),
        orderNumber: order.orderNumber,
        catererId: String(order.providerId),
        businessName: order.caterer?.businessName || 'Deleted caterer',
        customerName: order.customerName,
        totalAmount: order.totalAmount,
        status: order.status,
        paymentStatus: order.paymentStatus,
        createdAt: order.createdAt
      })),
      recentReviews: recentReviews.map(review => ({
        id: String(review._id),
        catererId: String(review.providerId),
        businessName: review.caterer?.businessName || 'Deleted caterer',
        customerName: review.customerName,
        rating: review.rating,
        comment: review.comment || '',
        createdAt: review.createdAt
      }))
    });
  } catch (error) {
    sendError(res, error, { message: 'Server error', error: error.message });
  }
});

// Directory of approved caterers with all-time orders, paid value and rating (read-only)
router.get('/caterers', authenticate, isSuperAdmin, async (req, res) => {
  try {
    const [caterers, orderStats, reviewStats] = await Promise.all([
      User.find({ role: 'cateringProvider', approvalStatus: 'approved' })
        .select('businessName fullName email logo address isActive createdAt')
        .sort({ createdAt: -1 })
        .lean(),
      Order.aggregate([
        { $group: {
          _id: '$providerId',
          orders: { $sum: 1 },
          paidOrders: { $sum: { $cond: [isPaidValue, 1, 0] } },
          paidValue: { $sum: { $cond: [isPaidValue, '$totalAmount', 0] } }
        } }
      ]),
      Review.aggregate([
        { $group: { _id: '$providerId', reviewCount: { $sum: 1 }, rating: { $avg: '$rating' } } }
      ])
    ]);
    const ordersBy = new Map(orderStats.map(row => [String(row._id), row]));
    const reviewsBy = new Map(reviewStats.map(row => [String(row._id), row]));

    res.json(caterers.map(caterer => {
      const id = String(caterer._id);
      const orders = ordersBy.get(id);
      const reviews = reviewsBy.get(id);
      return {
        id,
        businessName: caterer.businessName || '',
        fullName: caterer.fullName || '',
        email: caterer.email,
        logo: caterer.logo || '',
        address: caterer.address || '',
        isActive: caterer.isActive !== false,
        createdAt: caterer.createdAt,
        orders: orders?.orders || 0,
        paidOrders: orders?.paidOrders || 0,
        paidValue: orders?.paidValue || 0,
        rating: reviews ? Math.round(reviews.rating * 10) / 10 : null,
        reviewCount: reviews?.reviewCount || 0
      };
    }));
  } catch (error) {
    sendError(res, error, { message: 'Server error', error: error.message });
  }
});

export default router;
