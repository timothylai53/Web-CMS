import express from 'express';
import User from '../models/User.js';
import { authenticate, isSuperAdmin } from '../middleware/auth.js';
import { PRIVATE_FIELDS } from '../models/User.js';
import { sendError, validateObjectId } from '../utils/errors.js';
import { changePassword } from '../utils/password.js';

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

// Update the signed-in user's own details. Only the fields sent are changed;
// email, role and approval can never be changed here.
const PHONE_PATTERN = /^\+?[0-9\s\-()]{6,20}$/;
const asText = value => (typeof value === 'string' ? value.trim() : value);

router.put('/profile', authenticate, async (req, res) => {
  try {
    const updates = {};
    // Accept "phoneNumber" from older clients, but the schema field is "phone"
    const phone = asText(req.body.phone ?? req.body.phoneNumber);
    const fullName = asText(req.body.fullName);
    const address = asText(req.body.address);
    const username = asText(req.body.username);

    if (fullName !== undefined) {
      if (!fullName) return res.status(400).json({ message: 'Enter your full name' });
      if (fullName.length > 100) return res.status(400).json({ message: 'Full name must be 100 characters or fewer' });
      updates.fullName = fullName;
    }
    if (phone !== undefined) {
      if (phone && !PHONE_PATTERN.test(phone)) return res.status(400).json({ message: 'Enter a valid phone number' });
      updates.phone = phone;
    }
    if (address !== undefined) {
      if (String(address).length > 300) return res.status(400).json({ message: 'Address must be 300 characters or fewer' });
      updates.address = address;
    }
    if (username !== undefined) {
      if (!username) return res.status(400).json({ message: 'Enter a username' });
      updates.username = username;
    }

    const user = await User.findByIdAndUpdate(
      req.user.userId,
      updates,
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

// Change the signed-in user's password (customers; caterers also have /provider/change-password)
router.put('/change-password', authenticate, changePassword);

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
