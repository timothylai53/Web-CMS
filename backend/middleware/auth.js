import jwt from 'jsonwebtoken';
import User from '../models/User.js';
import { getSystemConfig } from '../models/SystemConfig.js';

/**
 * Authentication Middleware
 * Purpose: Verify JWT tokens and enforce role-based access control
 *
 * The user is re-loaded from the database on every request so that role,
 * approval status and deactivation take effect immediately instead of only
 * when the 7-day token expires.
 */

export const authenticate = async (req, res, next) => {
  try {
    const token = req.headers.authorization?.split(' ')[1];

    if (!token) {
      return res.status(401).json({ message: 'No token provided' });
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(decoded.userId).select('role approvalStatus isActive').lean();

    if (!user) {
      return res.status(401).json({ message: 'Invalid or expired token' });
    }

    if (user.isActive === false) {
      return res.status(403).json({ message: 'Your account has been deactivated. Please contact support.' });
    }

    if (user.role !== 'superadmin' && (await getSystemConfig()).maintenanceMode) {
      return res.status(503).json({ message: 'The system is under maintenance. Please try again later.' });
    }

    req.user = {
      userId: String(user._id),
      role: user.role,
      approvalStatus: user.approvalStatus
    };
    next();
  } catch (error) {
    return res.status(401).json({ message: 'Invalid or expired token' });
  }
};

// Middleware for approved Catering Provider access
export const isCateringProvider = (req, res, next) => {
  if (req.user.role !== 'cateringProvider') {
    return res.status(403).json({ message: 'Access denied. Catering Provider only.' });
  }
  if (req.user.approvalStatus !== 'approved') {
    return res.status(403).json({ message: 'Access denied. Your provider account has not been approved.' });
  }
  next();
};

// Middleware for Super Admin access
export const isSuperAdmin = (req, res, next) => {
  if (req.user.role !== 'superadmin') {
    return res.status(403).json({ message: 'Access denied. Super Admin only.' });
  }
  next();
};

// Kept for backward compatibility; identical to isCateringProvider
export const isApprovedProvider = isCateringProvider;

// Legacy support (deprecated, use isCateringProvider instead)
export const isAdmin = isCateringProvider;
