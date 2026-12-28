import express from 'express';
import User from '../models/User.js';
import { authenticate, isSuperAdmin } from '../middleware/auth.js';
import { PRIVATE_FIELDS } from '../models/User.js';
import { sendError, validateObjectId } from '../utils/errors.js';

const router = express.Router();

// Get user profile
router.get('/profile', authenticate, async (req, res) => {
  try {
    const user = await User.findById(req.user.userId).select(PRIVATE_FIELDS);
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }
    res.json(user);
  } catch (error) {
    sendError(res, error, { message: 'Server error', error: error.message });
  }
});

// Update user profile
router.put('/profile', authenticate, async (req, res) => {
  try {
    // Accept "phoneNumber" from older clients, but the schema field is "phone"
    const { username, address } = req.body;
    const phone = req.body.phone ?? req.body.phoneNumber;
    const user = await User.findByIdAndUpdate(
      req.user.userId,
      { username, phone, address },
      { new: true, runValidators: true }
    ).select(PRIVATE_FIELDS);

    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    res.json({ message: 'Profile updated', user });
  } catch (error) {
    sendError(res, error, { message: 'Server error', error: error.message });
  }
});

// Get all users (Super Admin only)
router.get('/', authenticate, isSuperAdmin, async (req, res) => {
  try {
    const users = await User.find().select(PRIVATE_FIELDS).sort({ createdAt: -1 });
    res.json(users);
  } catch (error) {
    sendError(res, error, { message: 'Server error', error: error.message });
  }
});

export default router;
