import express from 'express';
import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import User from '../models/User.js';
import { sendPasswordResetEmail } from '../services/emailService.js';
import { PRIVATE_FIELDS } from '../models/User.js';
import { sendError, isValidDocumentData } from '../utils/errors.js';
import { getSystemConfig } from '../models/SystemConfig.js';
import { recordLogin } from '../models/LoginLog.js';
import { checkSignInLimit, lockedMessage, LOCKED_REASON } from '../utils/signInLimit.js';

const router = express.Router();

// Strings only: blocks NoSQL operator injection such as { "$ne": null }
const asString = (value) => (typeof value === 'string' ? value.trim() : '');

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const RESET_LINK_LIFETIME_MS = 30 * 60 * 1000;
// One reset email per account per minute, so nobody can flood someone's inbox
const RESET_RESEND_AFTER_MS = 60 * 1000;
const resetSentRecently = (user) => Boolean(user.resetPasswordExpiresAt) &&
  Date.now() - (user.resetPasswordExpiresAt.getTime() - RESET_LINK_LIFETIME_MS) < RESET_RESEND_AFTER_MS;

// Register
router.post('/register', async (req, res) => {
  try {
    const { 
      fullName, phone, address, businessName,
      businessRegistration, foodLicense, bankStatement, halalCertificate 
    } = req.body;
    const username = asString(req.body.username);
    const email = asString(req.body.email).toLowerCase();
    const password = typeof req.body.password === 'string' ? req.body.password : '';
    const role = req.body.role;

    // Only customer and provider accounts can be self-registered.
    // Superadmin accounts are created via seed.js, never through the API.
    const allowedRoles = ['customer', 'cateringProvider'];
    const safeRole = role || 'customer';
    if (!allowedRoles.includes(safeRole)) {
      return res.status(400).json({ message: 'Invalid role' });
    }

    if (!username || !email || !password) {
      return res.status(400).json({ message: 'Username, email and password are required' });
    }
    if (username.includes('@')) {
      return res.status(400).json({ message: 'Usernames cannot contain @' });
    }
    if (!EMAIL_PATTERN.test(email)) {
      return res.status(400).json({ message: 'Please enter a valid email address' });
    }
    if (password.length < 6) {
      return res.status(400).json({ message: 'Password must be at least 6 characters long' });
    }

    // Super admin switches in System Settings
    const config = await getSystemConfig();
    if (config.maintenanceMode) {
      return res.status(503).json({ message: 'The system is under maintenance. Please try again later.' });
    }
    if (!config.registrationEnabled) {
      return res.status(403).json({ message: 'New registrations are currently closed.' });
    }
    if (safeRole === 'cateringProvider' && !config.providerRegistrationEnabled) {
      return res.status(403).json({ message: 'Catering provider applications are currently closed.' });
    }

    if (safeRole === 'cateringProvider' && !asString(businessName)) {
      return res.status(400).json({ message: 'Business name is required for catering providers' });
    }
    if (![businessRegistration, foodLicense, bankStatement, halalCertificate].every(isValidDocumentData)) {
      return res.status(400).json({ message: 'Documents must be PDF, JPG or PNG files' });
    }

    // Check if user exists
    const existingUser = await User.findOne({ $or: [{ email }, { username }] });
    if (existingUser) {
      return res.status(400).json({ message: 'User already exists' });
    }

    // Create user with all fields
    const user = new User({
      username,
      email,
      password,
      fullName,
      phone,
      address,
      role: safeRole,
      businessName: businessName || '',
      businessRegistration: businessRegistration || null,
      foodLicense: foodLicense || null,
      bankStatement: bankStatement || null,
      halalCertificate: halalCertificate || null
    });

    await user.save();

    // Token is returned for customers; providers cannot use it until approved
    const token = jwt.sign(
      { userId: user._id, role: user.role },
      process.env.JWT_SECRET,
      { expiresIn: '7d' }
    );

    res.status(201).json({
      message: 'User registered successfully',
      token,
      user: {
        id: user._id,
        username: user.username,
        email: user.email,
        fullName: user.fullName,
        role: user.role,
        businessName: user.businessName,
        approvalStatus: user.approvalStatus,
        isActive: user.isActive
      }
    });
  } catch (error) {
    console.error('Registration error:', error);
    sendError(res, error, { message: 'Server error', error: error.message });
  }
});

// Login
router.post('/login', async (req, res) => {
  // The sign-in form takes an email or a username, sent as "email"
  const identifier = asString(req.body?.email);
  let email = identifier.toLowerCase();
  const ip = req.ip || '';
  try {
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!identifier || !password) {
      return res.status(400).json({ message: 'Email and password are required' });
    }

    // Usernames never contain @ (see register), so this tells the two apart.
    // A username is matched exactly, as a plain string.
    const user = identifier.includes('@')
      ? await User.findOne({ email })
      : await User.findOne({ username: identifier });
    // Failed tries count against the account, however it was named
    if (user) email = user.email;

    // Too many wrong guesses lately: refuse before even checking the password
    const limit = await checkSignInLimit({ email, ip });
    if (limit.locked) {
      await recordLogin({ email, success: false, reason: LOCKED_REASON, ip });
      res.set('Retry-After', String(Math.ceil(limit.retryAfterMs / 1000)));
      return res.status(429).json({ message: lockedMessage(limit.retryAfterMs) });
    }

    if (!user) {
      await recordLogin({ email, success: false, reason: 'Unknown email', ip });
      return res.status(401).json({ message: 'Invalid credentials' });
    }

    // Check password
    const isMatch = await user.comparePassword(password);
    if (!isMatch) {
      await recordLogin({ email, userId: user._id, role: user.role, success: false, reason: 'Wrong password', ip });
      return res.status(401).json({ message: 'Invalid credentials' });
    }

    const config = await getSystemConfig();
    if (config.maintenanceMode && user.role !== 'superadmin') {
      await recordLogin({ email, userId: user._id, role: user.role, success: false, reason: 'Maintenance mode', ip });
      return res.status(503).json({ message: 'The system is under maintenance. Please try again later.' });
    }

    await recordLogin({ email, userId: user._id, role: user.role, success: true, ip });

    // Generate token
    const token = jwt.sign(
      { userId: user._id, role: user.role },
      process.env.JWT_SECRET,
      { expiresIn: '7d' }
    );

    res.json({
      message: 'Login successful',
      token,
      user: {
        id: user._id,
        username: user.username,
        email: user.email,
        fullName: user.fullName,
        phone: user.phone,
        address: user.address,
        role: user.role,
        businessName: user.businessName,
        approvalStatus: user.approvalStatus,
        rejectionReason: user.rejectionReason,
        isActive: user.isActive
      }
    });
  } catch (error) {
    sendError(res, error, { message: 'Server error', error: error.message });
  }
});

// Verify token
router.get('/verify', async (req, res) => {
  try {
    const token = req.headers.authorization?.split(' ')[1];
    
    if (!token) {
      return res.status(401).json({ message: 'No token provided' });
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(decoded.userId).select(PRIVATE_FIELDS);

    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    res.json({ user });
  } catch (error) {
    res.status(401).json({ message: 'Invalid token' });
  }
});

// Forgot password
router.post('/forgot-password', async (req, res) => {
  try {
    const email = String(req.body?.email || '').trim().toLowerCase();

    if (!email) {
      return res.status(400).json({ message: 'Email is required' });
    }

    const user = await User.findOne({ email });

    if (user && resetSentRecently(user)) {
      console.log('📧 Password reset email already sent in the last minute; not sending another');
    } else if (user) {
      const resetToken = crypto.randomBytes(32).toString('hex');
      const resetTokenHash = crypto.createHash('sha256').update(resetToken).digest('hex');

      user.resetPasswordTokenHash = resetTokenHash;
      user.resetPasswordExpiresAt = new Date(Date.now() + RESET_LINK_LIFETIME_MS);
      await user.save();

      const emailResult = await sendPasswordResetEmail({
        to: user.email,
        fullName: user.fullName || user.username,
        resetToken
      });

      if (emailResult?.sent) {
        console.log('📧 Password reset email queued:', {
          to: user.email,
          messageId: emailResult.messageId || null,
          statusCode: emailResult.statusCode || null
        });
      } else {
        console.warn('📧 Password reset email not sent:', {
          to: user.email,
          code: emailResult?.code || null,
          error: emailResult?.error || null
        });
      }
    } else {
      console.log('📧 Forgot password requested for non-registered email');
    }

    return res.json({
      message: 'If an account exists for that email, a password reset link has been sent.'
    });
  } catch (error) {
    console.error('Forgot password error:', error);
    return sendError(res, error, { message: 'Server error', error: error.message });
  }
});

// Reset password
router.post('/reset-password', async (req, res) => {
  try {
    const token = String(req.body?.token || '').trim();
    const newPassword = String(req.body?.password || '');

    if (!token || !newPassword) {
      return res.status(400).json({ message: 'Token and password are required' });
    }

    if (newPassword.length < 6) {
      return res.status(400).json({ message: 'Password must be at least 6 characters long' });
    }

    const tokenHash = crypto.createHash('sha256').update(token).digest('hex');

    const user = await User.findOne({
      resetPasswordTokenHash: tokenHash,
      resetPasswordExpiresAt: { $gt: new Date() }
    });

    if (!user) {
      return res.status(400).json({ message: 'Invalid or expired reset token' });
    }

    user.password = newPassword;
    user.resetPasswordTokenHash = null;
    user.resetPasswordExpiresAt = null;
    await user.save();

    return res.json({ message: 'Password has been reset successfully' });
  } catch (error) {
    console.error('Reset password error:', error);
    return sendError(res, error, { message: 'Server error', error: error.message });
  }
});

// Get all approved catering providers
router.get('/providers', async (req, res) => {
  try {
    const providers = await User.find({ 
      role: 'cateringProvider',
      approvalStatus: 'approved',
      isActive: true
    }).select('_id businessName email createdAt');
    
    res.json(providers);
  } catch (error) {
    sendError(res, error, { message: 'Server error', error: error.message });
  }
});

export default router;
