import mongoose from 'mongoose';
import { nextDailyId } from './Counter.js';

const orderSchema = new mongoose.Schema({
  orderNumber: {
    type: String,
    unique: true
  },
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  packageId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Package',
    required: true
  },
  providerId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  packageName: String,
  packagePrice: Number,
  numberOfPax: {
    type: Number,
    required: true
  },
  eventDate: {
    type: Date,
    required: [true, 'Event date is required']
  },
  eventTime: {
    type: String,
    required: [true, 'Event time is required']
  },
  location: {
    type: String,
    required: [true, 'Event location is required']
  },
  customerName: {
    type: String,
    required: [true, 'Customer name is required']
  },
  customerPhone: {
    type: String,
    required: [true, 'Customer phone is required']
  },
  customerEmail: {
    type: String,
    required: [true, 'Customer email is required']
  },
  selectedFoods: [String],
  selectedDrinks: [String],
  selectedCakes: [String],
  specialRequests: {
    type: String,
    default: ''
  },
  quotationId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Quotation'
  },
  isQuotationOrder: {
    type: Boolean,
    default: false
  },
  // What the total is made of, for the receipt (orders from before this have only the total)
  subtotal: Number,
  serviceFee: Number,
  deliveryFee: Number,
  totalAmount: {
    type: Number,
    required: true
  },
  status: {
    type: String,
    enum: ['pending', 'confirmed', 'preparing', 'completed', 'cancelled'],
    default: 'pending'
  },
  paymentStatus: {
    type: String,
    // refund_pending: the order was cancelled after it was paid and the money is owed back
    enum: ['pending', 'pending_verification', 'paid', 'refund_pending', 'refunded'],
    default: 'pending'
  },
  refundedAt: {
    type: Date,
    default: null
  },
  cancellationReason: {
    type: String,
    default: null
  },
  cancelledBy: {
    type: String,
    // 'system': the tidy-up cancelled an order never confirmed by its event day
    enum: ['customer', 'caterer', 'system', null],
    default: null
  },
  cancelledAt: {
    type: Date,
    default: null
  },
  // When the caterer was reminded to mark the event completed
  completionReminderAt: { type: Date, default: null },
  // Proof of a bank transfer the customer attached, for the caterer to match against their bank
  transferSlip: {
    type: new mongoose.Schema({ url: String, uploadedAt: Date }, { _id: false }),
    default: null
  },
  // A customer asking to cancel a confirmed order; the caterer accepts (cancels) or declines
  cancellationRequest: {
    type: new mongoose.Schema({ reason: String, requestedAt: Date }, { _id: false }),
    default: null
  },
  paymentMethod: {
    type: String,
    enum: ['card', 'fpx', 'grabpay', 'manual_transfer'],
    default: 'card'
  },
  paymentIntentId: {
    type: String,
    default: null
  },
  deliveryStatus: {
    type: String,
    enum: ['pending', 'preparing', 'in-transit', 'delivered'],
    default: 'pending'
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

// Generate order number before saving
orderSchema.pre('save', async function(next) {
  this.updatedAt = Date.now();
  
  // Generate order number: ORD-YYYYMMDD-XXX (atomic, no duplicates under concurrency)
  if (!this.orderNumber) {
    this.orderNumber = await nextDailyId('ORD');
  }
  
  next();
});

// My orders, a caterer's orders, bookings on a day, the order for a quote, and the tidy-up
orderSchema.index({ userId: 1, createdAt: -1 });
orderSchema.index({ providerId: 1, createdAt: -1 });
orderSchema.index({ providerId: 1, eventDate: 1, status: 1 });
orderSchema.index({ quotationId: 1 });
orderSchema.index({ status: 1, eventDate: 1 });

export default mongoose.model('Order', orderSchema);
