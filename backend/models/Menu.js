import mongoose from 'mongoose';

const packageSchema = new mongoose.Schema({
  name: {
    type: String,
    required: [true, 'Package name is required'],
    trim: true
  },
  price: {
    type: Number,
    required: [true, 'Package price is required'],
    min: [0, 'Package price cannot be negative']
  },
  description: {
    type: String,
    default: ''
  },
  maxPax: {
    type: Number,
    min: [1, 'Maximum guests must be at least 1'],
    default: 100
  },
  minPax: {
    type: Number,
    min: 1,
    default: 1
  },
  discountEnabled: {
    type: Boolean,
    default: false
  },
  discountMinPax: {
    type: Number,
    min: 2,
    default: null
  },
  discountedPrice: {
    type: Number,
    min: 0,
    default: null
  },
  isLumpSumPackage: {
    type: Boolean,
    default: false
  },
  category: {
    type: String,
    enum: ['basic', 'standard', 'premium', 'deluxe'],
    default: 'basic'
  },
  image: {
    type: String,
    default: null
  },
  waitersAvailable: {
    type: Boolean,
    default: false
  },
  waiterQuantity: {
    type: Number,
    min: 0,
    default: 0
  },
  waiterFee: {
    type: Number,
    min: 0,
    default: 0
  },
  venueAvailable: {
    type: Boolean,
    default: false
  },
  venueFee: {
    type: Number,
    min: 0,
    default: 0
  },
  venues: [{
    name: String,
    location: String,
    image: String
  }],
  mainDishLimit: {
    type: Number,
    min: 1,
    default: 8
  },
  sideDishLimit: {
    type: Number,
    min: 1,
    default: 5
  },
  beverageLimit: {
    type: Number,
    min: 1,
    default: 3
  },
  dessertLimit: {
    type: Number,
    min: 1,
    default: 3
  },
  providerId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  createdAt: {
    type: Date,
    default: Date.now
  }
});

const foodItemSchema = new mongoose.Schema({
  name: {
    type: String,
    required: [true, 'Food name is required'],
    trim: true
  },
  category: {
    type: String,
    enum: { values: ['rice', 'main', 'side', 'drink', 'dessert'], message: 'Invalid food category' },
    required: [true, 'Food category is required']
  },
  image: {
    type: String,
    default: null
  },
  available: {
    type: Boolean,
    default: true
  },
  providerId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  packageIds: {
    type: [mongoose.Schema.Types.ObjectId],
    ref: 'Package',
    default: []
  },
  createdAt: {
    type: Date,
    default: Date.now
  }
});

packageSchema.pre('validate', function(next) {
  if (this.minPax != null && this.maxPax != null && Number(this.minPax) > Number(this.maxPax)) {
    this.invalidate('minPax', 'Minimum guests cannot be more than maximum guests');
  }
  if (this.discountEnabled && this.discountedPrice != null && this.discountedPrice < 0) {
    this.invalidate('discountedPrice', 'Discounted price cannot be negative');
  }
  // On a per-guest package it's a big-group discount; on a lump sum it's the rate for extra guests
  if (this.discountEnabled && !this.isLumpSumPackage && this.discountedPrice != null
    && Number(this.discountedPrice) >= Number(this.price)) {
    this.invalidate('discountedPrice', 'The big-group price must be lower than the normal price per guest');
  }
  next();
});

packageSchema.index({ providerId: 1 });
foodItemSchema.index({ providerId: 1, category: 1, name: 1 });

export const Package = mongoose.model('Package', packageSchema);
export const FoodItem = mongoose.model('FoodItem', foodItemSchema);
