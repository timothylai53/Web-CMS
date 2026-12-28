import express from 'express';
import User from '../models/User.js';
import { authenticate, isSuperAdmin } from '../middleware/auth.js';
import { PRIVATE_FIELDS } from '../models/User.js';
import { sendError, validateObjectId } from '../utils/errors.js';
import { getSystemConfig, updateSystemConfig } from '../models/SystemConfig.js';
import LoginLog from '../models/LoginLog.js';
import Order from '../models/Order.js';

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
      { $match: { paymentStatus: 'paid', createdAt: { $gte: new Date(now.getFullYear(), now.getMonth(), 1) } } },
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

export default router;
