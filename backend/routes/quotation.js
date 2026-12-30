import express from 'express';
import multer from 'multer';
import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs';
import crypto from 'crypto';
import mongoose from 'mongoose';
import Quotation from '../models/Quotation.js';
import User from '../models/User.js';
import { Package } from '../models/Menu.js';
import { authenticate, isAdmin } from '../middleware/auth.js';
import { limit } from '../middleware/security.js';
import { sendEmail, sendQuotationStatusEmail } from '../services/emailService.js';
import { sendError, validateObjectId, escapeHtml } from '../utils/errors.js';
import { bookingDateProblem, AVAILABILITY_FIELDS } from '../services/availability.js';
import { quoteValidUntil, isQuoteExpired } from '../utils/quoteExpiry.js';
import { dayKey, dayRange, formatDay } from '../utils/availability.js';
import { notify, money, eventDay } from '../services/notifications.js';
import { reopenLapsedQuotes } from '../services/quoteLapse.js';
import { withoutLinkSignature } from '../utils/fileLinks.js';

const router = express.Router();
router.param('id', validateObjectId);

const PACKAGE_POPULATE_FIELDS = 'name price discountEnabled discountMinPax discountedPrice waitersAvailable waiterQuantity waiterFee venueAvailable venueFee';

// Fields a customer may set when requesting a quotation
const CUSTOMER_CREATE_FIELDS = [
  'providerId', 'packageId', 'customerName', 'email', 'phoneNumber',
  'eventDate', 'eventTime', 'location', 'numberOfGuests', 'eventType',
  'selectedFoods', 'selectedDrinks', 'selectedCakes', 'additionalRequests'
];

// Fields a provider may change when quoting
const PROVIDER_UPDATE_FIELDS = ['status', 'quotedAmount', 'adminNotes', 'quotationPdfUrl', 'quotationPdfName'];
const PROVIDER_STATUSES = ['pending', 'reviewed', 'quoted', 'quotedEdited'];
// The quote PDF link must be one this server stored from /upload-pdf
const QUOTATION_PDF_PATH = /^\/uploads\/quotations\/quotation-[a-f0-9]{32}\.pdf$/;

const pick = (source, fields) => fields.reduce((result, field) => {
  if (source?.[field] !== undefined) result[field] = source[field];
  return result;
}, {});

const sameId = (a, b) => Boolean(a) && Boolean(b) && String(a._id || a) === String(b._id || b);

// Loads a quotation that belongs to the logged-in provider, or sends 403/404
const findProviderQuotation = async (req, res) => {
  const quotation = await Quotation.findById(req.params.id);
  if (!quotation) {
    res.status(404).json({ message: 'Quotation not found' });
    return null;
  }
  if (!sameId(quotation.providerId, req.user.userId)) {
    res.status(403).json({ message: 'You can only manage your own quotations' });
    return null;
  }
  return quotation;
};

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const quotationUploadsDir = path.join(__dirname, '..', 'uploads', 'quotations');
if (!fs.existsSync(quotationUploadsDir)) {
  fs.mkdirSync(quotationUploadsDir, { recursive: true });
}

const quotationPdfStorage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, quotationUploadsDir),
  filename: (req, file, cb) => {
    // 128-bit random name: quotation PDF links cannot be guessed
    cb(null, `quotation-${crypto.randomBytes(16).toString('hex')}.pdf`);
  }
});

const quotationPdfFilter = (req, file, cb) => {
  const isPdfMime = file.mimetype === 'application/pdf';
  const isPdfExt = path.extname(file.originalname || '').toLowerCase() === '.pdf';
  if (isPdfMime || isPdfExt) {
    cb(null, true);
  } else {
    cb(new Error('Only PDF files are allowed'), false);
  }
};

const uploadQuotationPdf = multer({
  storage: quotationPdfStorage,
  fileFilter: quotationPdfFilter,
  limits: { fileSize: 10 * 1024 * 1024 }
});

router.post('/upload-pdf', authenticate, isAdmin, uploadQuotationPdf.single('pdf'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ message: 'No PDF file uploaded' });
    }

    return res.status(201).json({
      message: 'Quotation PDF uploaded successfully',
      pdfPath: `/uploads/quotations/${req.file.filename}`,
      fileName: req.file.originalname || req.file.filename
    });
  } catch (error) {
    return sendError(res, error, { message: 'Server error', error: error.message });
  }
});

// Create quotation request (customers only)
router.post('/', authenticate, limit('quoteRequests'), async (req, res) => {
  try {
    if (req.user.role !== 'customer') {
      return res.status(403).json({ message: 'Only customers can request quotations' });
    }

    const { providerId, packageId, eventDate } = req.body;
    if (!mongoose.Types.ObjectId.isValid(providerId)) {
      return res.status(400).json({ message: 'A valid catering provider is required' });
    }
    const provider = await User.findOne({ _id: providerId, role: 'cateringProvider', approvalStatus: 'approved', isActive: true }).select(AVAILABILITY_FIELDS);
    if (!provider) {
      return res.status(400).json({ message: 'This catering provider is not available' });
    }
    if (packageId) {
      if (!mongoose.Types.ObjectId.isValid(packageId) || !(await Package.exists({ _id: packageId, providerId }))) {
        return res.status(400).json({ message: 'Package does not belong to this provider' });
      }
    }
    const date = new Date(eventDate);
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    if (!eventDate || Number.isNaN(date.getTime())) {
      return res.status(400).json({ message: 'A valid event date is required' });
    }
    if (date < startOfToday) {
      return res.status(400).json({ message: 'Event date cannot be in the past' });
    }
    const dateProblem = await bookingDateProblem(provider, date);
    if (dateProblem) {
      return res.status(400).json({ message: dateProblem });
    }

    // The same package for the same day while an earlier request is still open is usually a
    // double click or a forgotten request; the customer can still send it on purpose
    if (req.body.confirmDuplicate !== true) {
      const { start, end } = dayRange(dayKey(date));
      const open = await Quotation.findOne({
        userId: req.user.userId,
        providerId,
        packageId: packageId || null,
        eventDate: { $gte: start, $lt: end },
        status: { $in: ['pending', 'reviewed', 'quoted', 'quotedEdited'] }
      }).select('quotationId');
      if (open) {
        return res.status(409).json({
          code: 'duplicate-request',
          duplicateOf: open._id,
          message: `You already asked ${provider.businessName || 'this caterer'} for a quote for this package on ${formatDay(dayKey(date))} (${open.quotationId}). It's in My quotations.`
        });
      }
    }

    const quotation = new Quotation({
      ...pick(req.body, CUSTOMER_CREATE_FIELDS),
      userId: req.user.userId,
      status: 'pending'
    });
    await quotation.save();
    
    const populatedQuotation = await Quotation.findById(quotation._id)
      .populate('userId', 'username email')
      .populate('providerId', 'businessName email');

    await notify(provider._id, {
      type: 'quote-requested',
      title: 'New quote request',
      body: `${quotation.customerName} · ${quotation.numberOfGuests} guests on ${eventDay(quotation.eventDate)}`,
      link: '/provider/quotations',
      refId: quotation._id
    });

    const customerEmail = populatedQuotation?.email || populatedQuotation?.userId?.email;
    const customerName = populatedQuotation?.customerName || populatedQuotation?.userId?.username || 'Customer';
    const providerEmail = populatedQuotation?.providerId?.email;
    const providerName = populatedQuotation?.providerId?.businessName || 'Provider';

    await Promise.all([
      sendEmail({
        to: customerEmail,
        subject: `Quotation Request Received - ${populatedQuotation?.quotationId || 'Quotation'}`,
        text: `Hi ${customerName},\n\nYour quotation request ${populatedQuotation?.quotationId || ''} has been submitted successfully.\nStatus: PENDING\n\nWe will update you once the quotation is reviewed.`,
        html: `
          <div style="font-family: Arial, sans-serif; line-height: 1.6; color: #0f172a;">
            <h2 style="margin-bottom: 8px;">Quotation Request Received</h2>
            <p>Hi ${escapeHtml(customerName)},</p>
            <p>Your quotation request <strong>${populatedQuotation?.quotationId || '-'}</strong> has been submitted successfully.</p>
            <ul>
              <li><strong>Status:</strong> PENDING</li>
              <li><strong>Provider:</strong> ${escapeHtml(providerName)}</li>
            </ul>
            <p>We will notify you once the quotation is reviewed.</p>
          </div>
        `
      }),
      sendEmail({
        to: providerEmail,
        subject: `New Quotation Request - ${populatedQuotation?.quotationId || 'Quotation'}`,
        text: `Hi ${providerName},\n\nA new quotation request ${populatedQuotation?.quotationId || ''} has been submitted.\nCustomer: ${customerName}\nPlease log in to review and prepare the quotation.`,
        html: `
          <div style="font-family: Arial, sans-serif; line-height: 1.6; color: #0f172a;">
            <h2 style="margin-bottom: 8px;">New Quotation Request</h2>
            <p>Hi ${escapeHtml(providerName)},</p>
            <p>A new quotation request <strong>${populatedQuotation?.quotationId || '-'}</strong> has been submitted.</p>
            <ul>
              <li><strong>Customer:</strong> ${escapeHtml(customerName)}</li>
              <li><strong>Status:</strong> PENDING</li>
            </ul>
            <p>Please log in to review and prepare the quotation.</p>
          </div>
        `
      })
    ]);
    
    res.status(201).json({ 
      message: 'Quotation request submitted successfully', 
      quotation: populatedQuotation 
    });
  } catch (error) {
    sendError(res, error, { message: 'Server error', error: error.message });
  }
});

// Get user's quotations
router.get('/my-quotations', authenticate, async (req, res) => {
  try {
    const quotations = await Quotation.find({ userId: req.user.userId })
      .populate('providerId', 'businessName email phone')
      .populate('packageId', PACKAGE_POPULATE_FIELDS)
      .sort({ createdAt: -1 });
    await reopenLapsedQuotes(quotations);
    res.json(quotations);
  } catch (error) {
    sendError(res, error, { message: 'Server error', error: error.message });
  }
});

// Get all quotations (Admin only)
// Get all quotations (Admin & Catering Provider)
// 注意：我移除了原有的 isAdmin 中间件，改在内部判断角色，这样更安全灵活
router.get('/', authenticate, async (req, res) => {
  try {
    let query = {}; // 默认查全部

    // 1. 判断角色：如果是 cateringProvider，只查属于他自己的订单
    if (req.user.role === 'cateringProvider') {
      if (req.user.approvalStatus !== 'approved') {
        return res.status(403).json({ message: 'Access denied. Your provider account has not been approved.' });
      }
      query = { providerId: req.user.userId };
    } 
    // 2. 如果是 admin 或 superadmin，保持 query 为空，可以看全部
    else if (['admin', 'superadmin'].includes(req.user.role)) {
      query = {}; 
    } 
    // 3. 其他角色直接拒绝访问
    else {
      return res.status(403).json({ message: 'Not authorized to view these quotations' });
    }

    // 将上面决定好的 query 丢进 find() 里面
    const quotations = await Quotation.find(query)
      .populate('userId', 'username email')
      .populate('providerId', 'businessName email phone')
      .populate('packageId', PACKAGE_POPULATE_FIELDS)
      .sort({ createdAt: -1 });
    await reopenLapsedQuotes(quotations);
    res.json(quotations);
  } catch (error) {
    sendError(res, error, { message: 'Server error', error: error.message });
  }
});

// Get quotation by ID
router.get('/:id', authenticate, async (req, res) => {
  try {
    const quotation = await Quotation.findById(req.params.id)
      .populate('userId', 'username email')
      .populate('providerId', 'businessName email phone')
      .populate('packageId', PACKAGE_POPULATE_FIELDS);
    
    if (!quotation) {
      return res.status(404).json({ message: 'Quotation not found' });
    }

    // Customer who requested it, provider it was sent to, or superadmin
    const isOwner = sameId(quotation.userId, req.user.userId);
    const isOwningProvider = req.user.role === 'cateringProvider' && sameId(quotation.providerId, req.user.userId);
    if (!isOwner && !isOwningProvider && req.user.role !== 'superadmin') {
      return res.status(403).json({ message: 'Not authorized' });
    }

    res.json(quotation);
  } catch (error) {
    sendError(res, error, { message: 'Server error', error: error.message });
  }
});

// Update quotation (owning provider only)
router.put('/:id', authenticate, isAdmin, async (req, res) => {
  try {
    const existing = await findProviderQuotation(req, res);
    if (!existing) return;

    const updates = pick(req.body, PROVIDER_UPDATE_FIELDS);
    // The app sends back the signed link it was given; the plain path is what gets stored
    if (updates.quotationPdfUrl != null) updates.quotationPdfUrl = withoutLinkSignature(String(updates.quotationPdfUrl));
    if (updates.status !== undefined && !PROVIDER_STATUSES.includes(updates.status)) {
      return res.status(400).json({ message: 'Invalid quotation status' });
    }
    if (updates.quotationPdfUrl != null && !QUOTATION_PDF_PATH.test(String(updates.quotationPdfUrl))) {
      return res.status(400).json({ message: 'Upload the quotation PDF first' });
    }
    if (existing.status === 'expired') {
      return res.status(400).json({ message: 'This request expired because its event date has passed.' });
    }
    if (['accepted', 'rejected'].includes(existing.status)) {
      return res.status(400).json({ message: `Quotation has already been ${existing.status} by the customer` });
    }
    // A new price (or re-sending the quote) gives the customer a fresh week to accept it
    const status = updates.status ?? existing.status;
    if (updates.status !== undefined || updates.quotedAmount !== undefined) {
      updates.validUntil = ['quoted', 'quotedEdited'].includes(status) ? quoteValidUntil(new Date(), existing.eventDate) : null;
    }
    updates.updatedAt = Date.now();

    const quotation = await Quotation.findByIdAndUpdate(
      req.params.id,
      updates,
      { new: true, runValidators: true }
    )
      .populate('userId', 'username email')
      .populate('providerId', 'businessName email')
      .populate('packageId', PACKAGE_POPULATE_FIELDS);

    if (!quotation) {
      return res.status(404).json({ message: 'Quotation not found' });
    }

    // Tell the customer when there is a new price or a newly sent quote, not for every save
    const PRICED = ['quoted', 'quotedEdited'];
    const priceChanged = quotation.status !== existing.status || Number(quotation.quotedAmount) !== Number(existing.quotedAmount);
    if (priceChanged && PRICED.includes(quotation.status)) {
      const caterer = quotation.providerId?.businessName || 'Your caterer';
      await notify(quotation.userId?._id || quotation.userId, {
        type: 'quote-ready',
        title: PRICED.includes(existing.status) ? `${caterer} updated your quote` : `Your quote from ${caterer} is ready`,
        body: `${money(quotation.quotedAmount)} for ${quotation.numberOfGuests} guests on ${eventDay(quotation.eventDate)}.`
          + (quotation.validUntil ? ` Accept it by ${eventDay(quotation.validUntil)}.` : ''),
        link: '/quotations',
        refId: quotation._id
      });
    }

    await sendQuotationStatusEmail({
      customerEmail: quotation?.email || quotation?.userId?.email,
      customerName: quotation?.customerName || quotation?.userId?.username,
      providerName: quotation?.providerId?.businessName,
      quotationId: quotation?.quotationId,
      status: quotation?.status,
      quotedAmount: quotation?.quotedAmount
    });

    res.json({ message: 'Quotation updated', quotation });
  } catch (error) {
    sendError(res, error, { message: 'Server error', error: error.message });
  }
});

// Customer accepts quotation
router.put('/:id/accept', authenticate, async (req, res) => {
  try {
    const quotation = await Quotation.findById(req.params.id);

    if (!quotation) {
      return res.status(404).json({ message: 'Quotation not found' });
    }

    // Verify user owns this quotation
    if (quotation.userId.toString() !== req.user.userId) {
      return res.status(403).json({ message: 'Not authorized to accept this quotation' });
    }

    // Only a quotation the provider has priced can be accepted
    if (!['quoted', 'quotedEdited', 'accepted'].includes(quotation.status) || !(Number(quotation.quotedAmount) > 0)) {
      return res.status(400).json({ message: 'This quotation has not been priced by the provider yet' });
    }

    if (quotation.status !== 'accepted') {
      const provider = await User.findById(quotation.providerId).select(AVAILABILITY_FIELDS);
      if (isQuoteExpired(quotation)) {
        return res.status(400).json({
          message: `This quote expired on ${formatDay(dayKey(quotation.validUntil))}. Ask ${provider?.businessName || 'the caterer'} to send you an updated one.`
        });
      }
      // The caterer may have blocked the day, or filled it, since they priced the quote
      const dateProblem = provider && await bookingDateProblem(provider, quotation.eventDate, { checkNotice: false });
      if (dateProblem) {
        return res.status(400).json({ message: dateProblem });
      }
    }

    // Update status to accepted; accepting again doesn't restart the time to pay
    if (quotation.status !== 'accepted') quotation.acceptedAt = new Date();
    quotation.status = 'accepted';
    quotation.updatedAt = Date.now();
    await quotation.save();

    const updatedQuotation = await Quotation.findById(quotation._id)
      .populate('userId', 'username email')
      .populate('providerId', 'businessName email phone')
      .populate('packageId', PACKAGE_POPULATE_FIELDS);

    await notify(quotation.providerId, {
      type: 'quote-accepted',
      title: `${quotation.customerName} accepted your quote`,
      body: `${quotation.quotationId} · ${money(quotation.quotedAmount)}. Waiting for their payment.`,
      link: '/provider/quotations',
      refId: quotation._id
    });

    await sendEmail({
      to: updatedQuotation?.providerId?.email,
      subject: `Quotation Accepted - ${updatedQuotation?.quotationId || 'Quotation'}`,
      text: `Your quotation ${updatedQuotation?.quotationId || ''} has been accepted by the customer.`,
      html: `<p>Your quotation <strong>${updatedQuotation?.quotationId || '-'}</strong> has been accepted by the customer.</p>`
    });

    res.json({ message: 'Quotation accepted', quotation: updatedQuotation });
  } catch (error) {
    sendError(res, error, { message: 'Server error', error: error.message });
  }
});

// Customer rejects quotation
router.put('/:id/reject', authenticate, async (req, res) => {
  try {
    const quotation = await Quotation.findById(req.params.id);

    if (!quotation) {
      return res.status(404).json({ message: 'Quotation not found' });
    }

    // Verify user owns this quotation
    if (quotation.userId.toString() !== req.user.userId) {
      return res.status(403).json({ message: 'Not authorized to reject this quotation' });
    }

    if (['accepted', 'rejected', 'expired'].includes(quotation.status)) {
      return res.status(400).json({ message: `This quotation has already been ${quotation.status === 'expired' ? 'closed' : quotation.status}` });
    }

    // Update status to rejected
    quotation.status = 'rejected';
    quotation.updatedAt = Date.now();
    await quotation.save();

    const updatedQuotation = await Quotation.findById(quotation._id)
      .populate('userId', 'username email')
      .populate('providerId', 'businessName email phone')
      .populate('packageId', PACKAGE_POPULATE_FIELDS);

    await notify(quotation.providerId, {
      type: 'quote-declined',
      title: `${quotation.customerName} declined your quote`,
      body: `${quotation.quotationId} · ${quotation.numberOfGuests} guests on ${eventDay(quotation.eventDate)}`,
      link: '/provider/quotations',
      refId: quotation._id
    });

    await sendEmail({
      to: updatedQuotation?.providerId?.email,
      subject: `Quotation Rejected - ${updatedQuotation?.quotationId || 'Quotation'}`,
      text: `Your quotation ${updatedQuotation?.quotationId || ''} has been rejected by the customer.`,
      html: `<p>Your quotation <strong>${updatedQuotation?.quotationId || '-'}</strong> has been rejected by the customer.</p>`
    });

    res.json({ message: 'Quotation rejected', quotation: updatedQuotation });
  } catch (error) {
    sendError(res, error, { message: 'Server error', error: error.message });
  }
});

// Delete quotation (owning provider only)
router.delete('/:id', authenticate, isAdmin, async (req, res) => {
  try {
    const quotation = await findProviderQuotation(req, res);
    if (!quotation) return;

    await quotation.deleteOne();
    res.json({ message: 'Quotation deleted' });
  } catch (error) {
    sendError(res, error, { message: 'Server error', error: error.message });
  }
});

export default router;
