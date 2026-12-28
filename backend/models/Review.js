import mongoose from 'mongoose';

// A customer's rating of a completed order (one review per order)
const reviewSchema = new mongoose.Schema({
  orderId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Order',
    required: true,
    unique: true
  },
  providerId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    index: true
  },
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  rating: {
    type: Number,
    required: [true, 'Rating is required'],
    min: [1, 'Rating must be between 1 and 5'],
    max: [5, 'Rating must be between 1 and 5'],
    validate: { validator: Number.isInteger, message: 'Rating must be a whole number' }
  },
  comment: {
    type: String,
    trim: true,
    maxlength: [1000, 'Comment cannot be longer than 1000 characters'],
    default: ''
  },
  // Snapshot shown publicly, e.g. "Jane C."
  customerName: {
    type: String,
    default: 'Customer'
  },
  createdAt: {
    type: Date,
    default: Date.now
  }
});

// "Jane Customer" -> "Jane C.", "jane" -> "jane"
export const publicCustomerName = (name) => {
  const words = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return 'Customer';
  if (words.length === 1) return words[0];
  return `${words[0]} ${words[words.length - 1].charAt(0).toUpperCase()}.`;
};

export default mongoose.model('Review', reviewSchema);
