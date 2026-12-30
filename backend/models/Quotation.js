import mongoose from 'mongoose';
import { nextDailyId } from './Counter.js';

const quotationSchema = new mongoose.Schema({
  quotationId: {
    type: String,
    unique: true
  },
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  providerId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  packageId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Package'
  },
  customerName: {
    type: String,
    required: true
  },
  email: {
    type: String,
    required: true
  },
  phoneNumber: {
    type: String,
    required: true
  },
  eventDate: {
    type: Date,
    required: true
  },
  eventTime: String,
  location: String,
  numberOfGuests: {
    type: Number,
    required: [true, 'Number of guests is required'],
    min: [1, 'Number of guests must be at least 1']
  },
  eventType: String,
  selectedFoods: [String],
  selectedDrinks: [String],
  selectedCakes: [String],
  additionalRequests: {
    type: String,
    default: ''
  },
  status: {
    type: String,
    enum: ['pending', 'reviewed', 'quoted', 'quotedEdited', 'accepted', 'rejected', 'expired'],
    default: 'pending'
  },
  quotedAmount: {
    type: Number,
    min: [0, 'Quoted amount cannot be negative'],
    default: null
  },
  adminNotes: {
    type: String,
    default: ''
  },
  // A priced quote can be accepted until this time (utils/quoteExpiry.js); null = never expires
  validUntil: {
    type: Date,
    default: null
  },
  quotationPdfUrl: {
    type: String,
    default: null
  },
  quotationPdfName: {
    type: String,
    default: null
  },
  // When the customer accepted; they then have 48 hours to pay (utils/orderRules.js payBy)
  acceptedAt: {
    type: Date,
    default: null
  },
  createdAt: {
    type: Date,
    default: Date.now
  },
  updatedAt: {
    type: Date,
    default: Date.now
  }
});

quotationSchema.pre('save', async function(next) {
  this.updatedAt = Date.now();

  // Generate quotationId: QR-YYYYMMDD-XXX (atomic sequence, no random collisions)
  if (!this.quotationId) {
    this.quotationId = await nextDailyId('QR');
  }

  next();
});

// My quotations, a caterer's quotations (and the duplicate-request check), and the tidy-up
quotationSchema.index({ userId: 1, createdAt: -1 });
quotationSchema.index({ providerId: 1, createdAt: -1 });
quotationSchema.index({ userId: 1, providerId: 1, packageId: 1, eventDate: 1 });
quotationSchema.index({ status: 1, eventDate: 1 });

export default mongoose.model('Quotation', quotationSchema);
