import express from 'express';
import User from '../models/User.js';
import { authenticate, isCateringProvider } from '../middleware/auth.js';
import { PRIVATE_FIELDS } from '../models/User.js';
import { sendError, validateObjectId, isValidDocumentData } from '../utils/errors.js';
import { operationsProblem, qrProblem, brandingProblem, OPERATION_FIELDS } from '../utils/providerSettings.js';
import { changePassword } from '../utils/password.js';
import { VISIBLE_PROVIDER_QUERY } from '../services/caterers.js';
import { cleanBlockedDates, cleanMaxEventsPerDay, dayKey } from '../utils/availability.js';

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
    // Live caterers only: never another kind of account
    const provider = await User.findOne({ _id: req.params.providerId, ...VISIBLE_PROVIDER_QUERY })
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
      businessName, address, phone,
      logo, banner, aboutUs, gallery
    } = req.body;

    const pictures = brandingProblem({ logo, banner, gallery });
    if (pictures) {
      return res.status(400).json({ message: pictures });
    }

    // The email is the caterer's sign-in, so it is never changed from the shop profile
    const updateData = {
      address,
      phone,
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
    // Only the fields sent change; the rules are checked as they will be after saving
    const changes = Object.fromEntries(OPERATION_FIELDS.filter(field => req.body?.[field] !== undefined).map(field => [field, req.body[field]]));
    const current = await User.findById(req.user.userId).select(OPERATION_FIELDS.join(' ')).lean();
    const problem = operationsProblem({ ...current, ...changes });
    if (problem) {
      return res.status(400).json({ message: problem });
    }

    await User.findByIdAndUpdate(req.user.userId, changes);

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

    const qr = qrProblem(bankQr);
    if (qr) {
      return res.status(400).json({ message: qr });
    }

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
router.put('/change-password', authenticate, isCateringProvider, changePassword);

// Availability: blocked days and how many events a day the caterer can take
const availabilityOf = (user) => ({
  blockedDates: (user.blockedDates || []).filter(day => day >= dayKey(new Date())),
  maxEventsPerDay: user.maxEventsPerDay ?? null,
  leadTimeDays: user.leadTimeDays ?? 0
});

router.get('/availability', authenticate, isCateringProvider, async (req, res) => {
  try {
    const user = await User.findById(req.user.userId).select('blockedDates maxEventsPerDay leadTimeDays');
    if (!user) return res.status(404).json({ message: 'Provider not found' });
    res.json(availabilityOf(user));
  } catch (error) {
    sendError(res, error, { message: 'Failed to load availability' });
  }
});

router.put('/availability', authenticate, isCateringProvider, async (req, res) => {
  try {
    const updates = {};
    if (req.body.blockedDates !== undefined) {
      const { dates, error } = cleanBlockedDates(req.body.blockedDates, dayKey(new Date()));
      if (error) return res.status(400).json({ message: error });
      updates.blockedDates = dates;
    }
    if (req.body.maxEventsPerDay !== undefined) {
      const { value, error } = cleanMaxEventsPerDay(req.body.maxEventsPerDay);
      if (error) return res.status(400).json({ message: error });
      updates.maxEventsPerDay = value;
    }

    const user = await User.findByIdAndUpdate(req.user.userId, updates, { new: true })
      .select('blockedDates maxEventsPerDay leadTimeDays');
    if (!user) return res.status(404).json({ message: 'Provider not found' });
    res.json({ message: 'Availability saved', ...availabilityOf(user) });
  } catch (error) {
    sendError(res, error, { message: 'Failed to save availability' });
  }
});

export default router;
