import express from 'express';
import Stripe from 'stripe';
import User from '../models/User.js';
import { authenticate } from '../middleware/auth.js';
import { computeOrderTotal, toCents, loadPayableQuotation } from '../services/pricing.js';
import { sendError, validateObjectId } from '../utils/errors.js';
import { VISIBLE_PROVIDER_QUERY } from '../services/caterers.js';

const router = express.Router();
router.param('id', validateObjectId);

// Stripe is created lazily so the key is read after dotenv has loaded,
// and so the server still starts when no Stripe key is configured.
export const getStripe = () => {
  if (!process.env.STRIPE_SECRET_KEY) {
    const error = new Error('Online payment is not configured (STRIPE_SECRET_KEY missing). Use Direct Bank Transfer / QR instead.');
    error.status = 503;
    throw error;
  }
  return new Stripe(process.env.STRIPE_SECRET_KEY);
};

router.post('/create-payment-intent', authenticate, async (req, res) => {
  try {
    const { quotationId, paymentMethod } = req.body;

    // The amount is always computed on the server from the accepted quotation,
    // never taken from the browser.
    const quotation = await loadPayableQuotation(quotationId, req.user.userId);
    const totalAmount = computeOrderTotal(quotation.quotedAmount);

    const methodTypes = {
      card: ['card'],
      fpx: ['fpx'],
      ewallet: ['grabpay']
    };

    const stripe = getStripe();
    const paymentIntent = await stripe.paymentIntents.create({
      amount: toCents(totalAmount),
      currency: 'myr',
      payment_method_types: methodTypes[paymentMethod] || ['card', 'fpx', 'grabpay'],
      metadata: {
        quotationId: String(quotation._id),
        userId: req.user.userId
      }
    });

    res.json({
      clientSecret: paymentIntent.client_secret,
      paymentIntentId: paymentIntent.id,
      totalAmount
    });
  } catch (error) {
    console.error('Stripe Error:', error.message);
    sendError(res, error);
  }
});

// Public route to get a live caterer's bank details (for customer checkout)
router.get('/:id', async (req, res) => {
  try {
    const provider = await User.findOne({ _id: req.params.id, ...VISIBLE_PROVIDER_QUERY })
      .select('businessName bankAccount bankName accountHolderName bankQr bankQrFileName');

    if (!provider) {
      return res.status(404).json({ message: 'Provider not found' });
    }

    // Wrap it in a 'profile' object so it matches the Vue frontend expectations
    res.json({ profile: provider });

  } catch (error) {
    console.error('Error fetching provider:', error);
    sendError(res, error, { message: 'Server error', error: error.message });
  }
});

export default router;
