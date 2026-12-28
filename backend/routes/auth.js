import express from 'express';
import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import User from '../models/User.js';
import { sendPasswordResetEmail } from '../services/emailService.js';

const router = express.Router();

// Register
router.post('/register', async (req, res) => {
  try {
    const { 
      username, email, password, role, fullName, phone, address, businessName,
      businessRegistration, foodLicense, bankStatement, halalCertificate 
    } = req.body;

    console.log('Registration attempt:', { 
      username, 
      email, 
      role, 
      hasDocs: !!(businessRegistration && foodLicense && bankStatement && halalCertificate)
    });

    // Only customer and provider accounts can be self-registered.
    // Superadmin accounts are created via seed.js, never through the API.
    const allowedRoles = ['customer', 'cateringProvider'];
    const safeRole = role || 'customer';
    if (!allowedRoles.includes(safeRole)) {
      return res.status(400).json({ message: 'Invalid role' });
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
    console.log('User saved successfully:', user._id);

    // Generate token (only for customers, providers need approval)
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
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

// Login
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;

    // Find user
    const user = await User.findOne({ email });
    if (!user) {
      return res.status(401).json({ message: 'Invalid credentials' });
    }

    // Check password
    const isMatch = await user.comparePassword(password);
    if (!isMatch) {
      return res.status(401).json({ message: 'Invalid credentials' });
    }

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
    res.status(500).json({ message: 'Server error', error: error.message });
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
    const user = await User.findById(decoded.userId).select('-password');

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

    if (user) {
      const resetToken = crypto.randomBytes(32).toString('hex');
      const resetTokenHash = crypto.createHash('sha256').update(resetToken).digest('hex');

      user.resetPasswordTokenHash = resetTokenHash;
      user.resetPasswordExpiresAt = new Date(Date.now() + 30 * 60 * 1000);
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
    return res.status(500).json({ message: 'Server error', error: error.message });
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
    return res.status(500).json({ message: 'Server error', error: error.message });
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
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

export default router;
