import express from 'express';
import User from '../models/User.js';
import { authenticate, isCateringProvider } from '../middleware/auth.js';
import { PRIVATE_FIELDS } from '../models/User.js';
import { sendError, validateObjectId, isValidDocumentData } from '../utils/errors.js';

/**
 * Provider Profile Routes
 * Purpose: Catering provider profile management
 * Role: cateringProvider only
 * Functions:
 *  - Get profile data
 *  - Update branding (logo, banner, about us, gallery)
 *  - Update operational rules (service area, lead time, MOV)
 *  - Update financial settings (bank account)
 *  - Upload compliance documents (requires approval)
 *  - Change password
 */

const router = express.Router();
router.param('providerId', validateObjectId);

// Public provider bank details (for payment page)
// Bank details for the payment page (signed-in users only)
router.get('/public/:providerId', authenticate, async (req, res) => {
  try {
    const provider = await User.findById(req.params.providerId)
      .select('businessName bankAccount bankName accountHolderName bankQr bankQrFileName');

    if (!provider) {
      return res.status(404).json({ message: 'Provider not found' });
    }

    res.json({
      profile: {
        businessName: provider.businessName || '',
        bankAccount: provider.bankAccount || '',
        bankName: provider.bankName || '',
        accountHolderName: provider.accountHolderName || '',
        bankQr: provider.bankQr || null,
        bankQrFileName: provider.bankQrFileName || ''
      }
    });
  } catch (error) {
    console.error('Error loading provider bank details:', error);
    sendError(res, error, { message: 'Server error', error: error.message });
  }
});

// Get provider profile
router.get('/profile', authenticate, isCateringProvider, async (req, res) => {
  try {
    const provider = await User.findById(req.user.userId).select(PRIVATE_FIELDS);
    
    if (!provider) {
      return res.status(404).json({ message: 'Provider not found' });
    }

    // Structure the response
    const response = {
      profile: {
        // Brand Identity
        businessName: provider.businessName || '',
        address: provider.address || '',
        phone: provider.phone || '',
        email: provider.email || '',
        logo: provider.logo || null,
        banner: provider.banner || null,
        aboutUs: provider.aboutUs || '',
        gallery: provider.gallery || [],

        // Operations
        serviceAreaType: provider.serviceAreaType || 'radius',
        deliveryRadius: provider.deliveryRadius || 50,
        serviceLocations: provider.serviceLocations || [],
        leadTimeDays: provider.leadTimeDays || 3,
        minimumOrderValue: provider.minimumOrderValue || 500,
        operatingDays: provider.operatingDays || ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'],
        operatingHours: provider.operatingHours || {
          Monday: { open: '09:00', close: '18:00' },
          Tuesday: { open: '09:00', close: '18:00' },
          Wednesday: { open: '09:00', close: '18:00' },
          Thursday: { open: '09:00', close: '18:00' },
          Friday: { open: '09:00', close: '18:00' },
          Saturday: { open: '09:00', close: '18:00' },
          Sunday: { open: '09:00', close: '18:00' }
        },

        // Financial
        bankAccount: provider.bankAccount || '',
        bankName: provider.bankName || '',
        accountHolderName: provider.accountHolderName || '',
        bankQr: provider.bankQr || null,                // <-- ADDED THIS
        bankQrFileName: provider.bankQrFileName || '',  // <-- ADDED THIS
        notifications: provider.notifications || {
          email: true,
          sms: false,
          dashboard: true
        }
      },
      documents: {
        businessRegistration: { 
          current: provider.businessRegistration || null, 
          pending: provider.businessRegistrationPending || false 
        },
        foodLicense: { 
          current: provider.foodLicense || null, 
          pending: provider.foodLicensePending || false 
        },
        bankStatement: { 
          current: provider.bankStatement || null, 
          pending: provider.bankStatementPending || false 
        },
        halalCertificate: { 
          current: provider.halalCertificate || null, 
          pending: provider.halalCertificatePending || false 
        }
      },
      pendingChanges: {
        businessName: provider.businessNamePending || false,
        bankAccount: provider.bankAccountPending || false
      }
    };

    res.json(response);
  } catch (error) {
    console.error('Error loading profile:', error);
    sendError(res, error, { message: 'Server error', error: error.message });
  }
});

// Update branding
router.put('/profile/branding', authenticate, isCateringProvider, async (req, res) => {
  try {
    const { 
      businessName, address, phone, email, 
      logo, banner, aboutUs, gallery, 
      pendingChanges 
    } = req.body;

    const updateData = {
      address,
      phone,
      email,
      logo,
      banner,
      aboutUs,
      gallery
    };

    // Business name changes always need superadmin approval (decided on the server,
    // the client's pendingChanges flag is ignored). An empty name can be set directly.
    const current = await User.findById(req.user.userId).select('businessName');
    if (typeof businessName === 'string' && businessName.trim() && businessName.trim() !== current?.businessName) {
      if (current?.businessName) {
        updateData.businessNamePending = true;
        updateData.pendingBusinessName = businessName.trim();
      } else {
        updateData.businessName = businessName.trim();
      }
    }

    await User.findByIdAndUpdate(req.user.userId, updateData, { runValidators: true });

    res.json({ message: 'Branding updated successfully' });
  } catch (error) {
    console.error('Error updating branding:', error);
    sendError(res, error, { message: 'Server error', error: error.message });
  }
});

// Update operations
router.put('/profile/operations', authenticate, isCateringProvider, async (req, res) => {
  try {
    const { 
      serviceAreaType, deliveryRadius, serviceLocations, 
      leadTimeDays, minimumOrderValue, 
      operatingDays, operatingHours 
    } = req.body;

    await User.findByIdAndUpdate(req.user.userId, {
      serviceAreaType,
      deliveryRadius,
      serviceLocations,
      leadTimeDays,
      minimumOrderValue,
      operatingDays,
      operatingHours
    });

    res.json({ message: 'Operational rules updated successfully' });
  } catch (error) {
    console.error('Error updating operations:', error);
    sendError(res, error, { message: 'Server error', error: error.message });
  }
});

// Update financial settings
router.put('/profile/financial', authenticate, isCateringProvider, async (req, res) => {
  try {
    const { 
      bankAccount, bankName, accountHolderName, bankQr, bankQrFileName,
      notifications, pendingChanges 
    } = req.body;

    const updateData = {
      bankName,
      accountHolderName,
      bankQr,
      bankQrFileName,
      notifications
    };

    // Bank account changes always need superadmin approval (decided on the server).
    // The first bank account of a provider can be set directly.
    const current = await User.findById(req.user.userId).select('bankAccount');
    if (typeof bankAccount === 'string' && bankAccount.trim() && bankAccount.trim() !== current?.bankAccount) {
      if (current?.bankAccount) {
        updateData.bankAccountPending = true;
        updateData.pendingBankAccount = bankAccount.trim();
      } else {
        updateData.bankAccount = bankAccount.trim();
      }
    }

    await User.findByIdAndUpdate(req.user.userId, updateData);

    res.json({ message: 'Financial settings updated successfully' });
  } catch (error) {
    console.error('Error updating financial settings:', error);
    sendError(res, error, { message: 'Server error', error: error.message });
  }
});

// Upload document (requires approval)
router.post('/upload-document', authenticate, isCateringProvider, async (req, res) => {
  try {
    const { documentType, documentData } = req.body;

    // Map document types to pending fields
    const pendingFieldMap = {
      businessRegistration: 'businessRegistrationPending',
      foodLicense: 'foodLicensePending',
      bankStatement: 'bankStatementPending',
      halalCertificate: 'halalCertificatePending'
    };

    const storedDocFieldMap = {
      businessRegistration: 'pendingBusinessRegistration',
      foodLicense: 'pendingFoodLicense',
      bankStatement: 'pendingBankStatement',
      halalCertificate: 'pendingHalalCertificate'
    };

    if (!pendingFieldMap[documentType]) {
      return res.status(400).json({ message: 'Invalid document type' });
    }
    if (!documentData || !isValidDocumentData(documentData)) {
      return res.status(400).json({ message: 'Document must be a PDF, JPG or PNG file' });
    }

    const updateData = {};
    updateData[pendingFieldMap[documentType]] = true;
    updateData[storedDocFieldMap[documentType]] = documentData;

    await User.findByIdAndUpdate(req.user.userId, updateData);

    res.json({ 
      message: 'Document uploaded successfully. Awaiting superadmin approval.',
      documentType 
    });
  } catch (error) {
    console.error('Error uploading document:', error);
    sendError(res, error, { message: 'Server error', error: error.message });
  }
});

// Change password
router.put('/change-password', authenticate, isCateringProvider, async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;

    // Get user with password
    const user = await User.findById(req.user.userId);
    
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    // Verify current password
    const isMatch = await user.comparePassword(currentPassword);
    if (!isMatch) {
      return res.status(401).json({ message: 'Current password is incorrect' });
    }

    if (!newPassword || String(newPassword).length < 6) {
      return res.status(400).json({ message: 'New password must be at least 6 characters long' });
    }

    // Assign the plain password; the User model's pre('save') hook hashes it.
    // (Hashing here as well would double-hash it and lock the provider out.)
    user.password = newPassword;
    await user.save();

    res.json({ message: 'Password changed successfully' });
  } catch (error) {
    console.error('Error changing password:', error);
    sendError(res, error, { message: 'Server error', error: error.message });
  }
});

export default router;
