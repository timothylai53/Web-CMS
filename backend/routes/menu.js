import express from 'express';
import multer from 'multer';
import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs';
import { Package, FoodItem } from '../models/Menu.js';
import { authenticate, isAdmin } from '../middleware/auth.js';
import { sendError, validateObjectId } from '../utils/errors.js';
import { visibleProviderIds } from '../services/caterers.js';

const router = express.Router();
router.param('id', validateObjectId);

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const packageUploadsDir = path.join(__dirname, '..', 'uploads', 'packages');
if (!fs.existsSync(packageUploadsDir)) {
  fs.mkdirSync(packageUploadsDir, { recursive: true });
}

const foodUploadsDir = path.join(__dirname, '..', 'uploads', 'foods');
if (!fs.existsSync(foodUploadsDir)) {
  fs.mkdirSync(foodUploadsDir, { recursive: true });
}

const packageImageStorage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, packageUploadsDir),
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    const ext = path.extname(file.originalname);
    cb(null, `package-${uniqueSuffix}${ext}`);
  }
});

const imageFilter = (req, file, cb) => {
  const allowedImages = ['image/jpeg', 'image/png', 'image/jpg', 'image/webp', 'image/gif'];
  if (allowedImages.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new Error('Only image files are allowed'), false);
  }
};

const uploadPackageImage = multer({
  storage: packageImageStorage,
  fileFilter: imageFilter,
  limits: { fileSize: 5 * 1024 * 1024 }
});

const foodImageStorage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, foodUploadsDir),
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    const ext = path.extname(file.originalname);
    cb(null, `food-${uniqueSuffix}${ext}`);
  }
});

const foodImageFilter = (req, file, cb) => {
  return imageFilter(req, file, cb);
};

const uploadFoodImage = multer({
  storage: foodImageStorage,
  fileFilter: foodImageFilter,
  limits: { fileSize: 5 * 1024 * 1024 }
});

router.post('/packages/upload-image', authenticate, isAdmin, uploadPackageImage.single('image'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ message: 'No image file uploaded' });
    }

    return res.status(201).json({
      message: 'Package image uploaded successfully',
      imagePath: `/uploads/packages/${req.file.filename}`
    });
  } catch (error) {
    return sendError(res, error, { message: 'Server error', error: error.message });
  }
});

router.post('/foods/upload-image', authenticate, isAdmin, uploadFoodImage.single('image'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ message: 'No image file uploaded' });
    }

    return res.status(201).json({
      message: 'Food image uploaded successfully',
      imagePath: `/uploads/foods/${req.file.filename}`
    });
  } catch (error) {
    return sendError(res, error, { message: 'Server error', error: error.message });
  }
});

// Get all packages (optionally filtered by providerId)
router.get('/packages', async (req, res) => {
  try {
    const { providerId } = req.query;
    // Only packages of approved, active caterers are listed
    const visibleIds = await visibleProviderIds();
    const query = providerId
      ? { providerId: visibleIds.some(id => String(id) === String(providerId)) ? providerId : null }
      : { providerId: { $in: visibleIds } };
    const packages = await Package.find(query)
      .populate('providerId', 'businessName email logo')
      .sort({ createdAt: -1 });
    res.json(packages);
  } catch (error) {
    sendError(res, error, { message: 'Server error', error: error.message });
  }
});

// Get package by ID
router.get('/packages/:id', async (req, res) => {
  try {
    const visibleIds = await visibleProviderIds();
    const package_ = await Package.findOne({ _id: req.params.id, providerId: { $in: visibleIds } })
      .populate('providerId', 'businessName logo')
      .lean();
    if (!package_) {
      return res.status(404).json({ message: 'Package not found' });
    }
    const foods = await FoodItem.find({ packageIds: package_._id, available: { $ne: false } }).lean();
    res.json({ ...package_, foods });
  } catch (error) {
    sendError(res, error, { message: 'Server error', error: error.message });
  }
});

// Create package (Provider only - creates for their own packages)
router.post('/packages', authenticate, isAdmin, async (req, res) => {
  try {
    const package_ = new Package({
      ...req.body,
      providerId: req.user.userId // Automatically set to authenticated provider
    });
    await package_.save();
    res.status(201).json({ message: 'Package created', package: package_ });
  } catch (error) {
    sendError(res, error, { message: 'Server error', error: error.message });
  }
});

// Update package (Provider can only update their own packages)
router.put('/packages/:id', authenticate, isAdmin, async (req, res) => {
  try {
    // First check if the package belongs to this provider
    const existingPackage = await Package.findById(req.params.id);
    if (!existingPackage) {
      return res.status(404).json({ message: 'Package not found' });
    }
    if (existingPackage.providerId.toString() !== req.user.userId) {
      return res.status(403).json({ message: 'You can only update your own packages' });
    }
    
    // set + save runs the full document validation (incl. minPax <= maxPax)
    const { _id, providerId, createdAt, ...changes } = req.body;
    existingPackage.set(changes);
    await existingPackage.save();
    res.json({ message: 'Package updated', package: existingPackage });
  } catch (error) {
    sendError(res, error, { message: 'Server error', error: error.message });
  }
});

// Delete package (Provider can only delete their own packages)
router.delete('/packages/:id', authenticate, isAdmin, async (req, res) => {
  try {
    // First check if the package belongs to this provider
    const package_ = await Package.findById(req.params.id);
    if (!package_) {
      return res.status(404).json({ message: 'Package not found' });
    }
    if (package_.providerId.toString() !== req.user.userId) {
      return res.status(403).json({ message: 'You can only delete your own packages' });
    }
    
    await Package.findByIdAndDelete(req.params.id);
    res.json({ message: 'Package deleted' });
  } catch (error) {
    sendError(res, error, { message: 'Server error', error: error.message });
  }
});

// Get all food items (optionally filtered by providerId)
router.get('/foods', async (req, res) => {
  try {
    const { providerId } = req.query;
    const query = providerId ? { providerId } : {};
    const foods = await FoodItem.find(query).sort({ category: 1, name: 1 });
    res.json(foods);
  } catch (error) {
    sendError(res, error, { message: 'Server error', error: error.message });
  }
});

// Get available food items (optionally filtered by providerId)
router.get('/foods/available', async (req, res) => {
  try {
    const { providerId } = req.query;
    const query = { available: true };
    if (providerId) {
      query.providerId = providerId;
    }
    const foods = await FoodItem.find(query).sort({ category: 1, name: 1 });
    res.json(foods);
  } catch (error) {
    sendError(res, error, { message: 'Server error', error: error.message });
  }
});

// Create food item (Provider only - creates for their own menu)
router.post('/foods', authenticate, isAdmin, async (req, res) => {
  try {
    const food = new FoodItem({
      ...req.body,
      providerId: req.user.userId // Automatically set to authenticated provider
    });
    await food.save();
    res.status(201).json({ message: 'Food item created', food });
  } catch (error) {
    sendError(res, error, { message: 'Server error', error: error.message });
  }
});

// Update food item (Provider can only update their own items)
router.put('/foods/:id', authenticate, isAdmin, async (req, res) => {
  try {
    // First check if the food item belongs to this provider
    const existingFood = await FoodItem.findById(req.params.id);
    if (!existingFood) {
      return res.status(404).json({ message: 'Food item not found' });
    }
    if (existingFood.providerId.toString() !== req.user.userId) {
      return res.status(403).json({ message: 'You can only update your own food items' });
    }
    
    const { _id, providerId, createdAt, ...changes } = req.body;
    existingFood.set(changes);
    await existingFood.save();
    res.json({ message: 'Food item updated', food: existingFood });
  } catch (error) {
    sendError(res, error, { message: 'Server error', error: error.message });
  }
});

// Delete food item (Provider can only delete their own items)
router.delete('/foods/:id', authenticate, isAdmin, async (req, res) => {
  try {
    // First check if the food item belongs to this provider
    const food = await FoodItem.findById(req.params.id);
    if (!food) {
      return res.status(404).json({ message: 'Food item not found' });
    }
    if (food.providerId.toString() !== req.user.userId) {
      return res.status(403).json({ message: 'You can only delete your own food items' });
    }
    
    await FoodItem.findByIdAndDelete(req.params.id);
    res.json({ message: 'Food item deleted' });
  } catch (error) {
    sendError(res, error, { message: 'Server error', error: error.message });
  }
});

export default router;
