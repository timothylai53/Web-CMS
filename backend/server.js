import dotenv from 'dotenv';

import express from 'express';
import cors from 'cors';
import mongoose from 'mongoose';
import path from 'path';
import { fileURLToPath } from 'url';

// Import routes
import authRoutes from './routes/auth.js';
import menuRoutes from './routes/menu.js';
import orderRoutes from './routes/order.js';
import quotationRoutes from './routes/quotation.js';
import userRoutes from './routes/user.js';
import adminRoutes from './routes/admin.js';
import providerRoutes from './routes/provider.js';
import inventoryRoutes from './routes/inventory.js';
import notificationRoutes from './routes/notifications.js';
import chatRoutes from './routes/chat.js';
import paymentRoutes from './routes/payment.js';
import aiRoutes from './routes/aiRoutes.js';
import { scheduleHousekeeping } from './services/housekeeping.js';
import { securityHeaders, limit } from './middleware/security.js';
import { PRIVATE_FOLDERS, PUBLIC_FOLDERS, requireSignedLink, signPrivateLinks } from './utils/fileLinks.js';
import catererRoutes from './routes/caterers.js';
import reviewRoutes from './routes/reviews.js';
import { checkEnv } from './utils/env.js';


// Get __dirname equivalent in ES modules
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load environment variables from backend/.env regardless of current working directory
dotenv.config({ path: path.join(__dirname, '.env') });

const envCheck = checkEnv(process.env);
envCheck.warnings.forEach(warning => console.warn(`⚠️  ${warning}`));
if (envCheck.errors.length) {
  envCheck.errors.forEach(error => console.error(`❌ ${error}`));
  process.exit(1);
}

const app = express();
const PORT = process.env.PORT || 5000;
app.disable('x-powered-by');
// Query strings give plain text only, never objects like ?id[$ne]=x that could reshape a database filter
app.set('query parser', 'simple');

// Middleware
app.use(securityHeaders);
app.use('/api', limit('api'));
// Local development only: accept the Vite dev/preview servers on localhost
app.use(cors({
  origin: /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/,
  credentials: true
}));
// Stripe signs the raw webhook body, so it must not be parsed as JSON first
app.use('/api/payment/webhook', express.raw({ type: 'application/json' }));
// Sign-up and the caterer profile send pictures and documents inside the JSON, so they take large
// bodies; everything else is kept small
const PICTURE_ROUTES = ['/api/auth/register', '/api/provider'];
app.use(PICTURE_ROUTES, express.json({ limit: '50mb' }));
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: false, limit: '1mb' }));

// Serve uploaded files, one folder at a time so nothing else under uploads is reachable.
// Photos are public; slips, quote PDFs and chat files need the signed link the API hands out.
// nosniff: browsers use the type the server sends instead of guessing from the content
const serveUploads = folder => express.static(path.join(__dirname, 'uploads', folder), {
  setHeaders: res => res.set('X-Content-Type-Options', 'nosniff')
});
for (const folder of PUBLIC_FOLDERS) app.use(`/api/uploads/${folder}`, serveUploads(folder));
for (const folder of PRIVATE_FOLDERS) {
  app.use(`/api/uploads/${folder}`, requireSignedLink(folder), (req, res, next) => {
    res.set({ 'Cache-Control': 'private, no-store', 'Referrer-Policy': 'no-referrer' });
    next();
  }, serveUploads(folder));
}
app.set('json replacer', signPrivateLinks);

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/menu', menuRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/quotations', quotationRoutes);
app.use('/api/users', userRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/provider', providerRoutes);
app.use('/api/inventory', inventoryRoutes);
app.use('/api/chat', chatRoutes);
app.use('/api/payment', paymentRoutes);
app.use('/api/ai', aiRoutes);
app.use('/api/caterers', catererRoutes);
app.use('/api/reviews', reviewRoutes);
app.use('/api/notifications', notificationRoutes);

// Health check
app.get('/api/health', (req, res) => {
  res.json({ status: 'OK', message: 'Server is running' });
});

// MongoDB Connection
const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/catering_management';

mongoose.connect(MONGODB_URI)
  .then(() => {
    console.log('✅ Connected to MongoDB');
    scheduleHousekeeping();
    app.listen(PORT, () => {
      console.log(`🚀 Server running on port ${PORT}`);
      console.log(`📡 API available at http://localhost:${PORT}/api`);
    });
  })
  .catch((error) => {
    console.error('❌ MongoDB connection error:', error);
    process.exit(1);
  });

// Unknown API routes -> JSON 404
app.use('/api', (req, res) => {
  res.status(404).json({ message: `Route not found: ${req.method} ${req.originalUrl}` });
});

// Error handling middleware
app.use((err, req, res, next) => {
  // Malformed JSON body
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ message: 'Invalid JSON in request body' });
  }
  if (err.type === 'entity.too.large') {
    return res.status(413).json({ message: 'Request is too large' });
  }
  // Upload problems: file too big, wrong field, or rejected by a fileFilter
  if (err.name === 'MulterError') {
    const message = err.code === 'LIMIT_FILE_SIZE' ? 'File is too large' : err.message;
    return res.status(400).json({ message });
  }
  if (/only .* allowed|file type not allowed/i.test(err.message || '')) {
    return res.status(400).json({ message: err.message });
  }

  console.error(err.stack);
  res.status(500).json({
    message: 'Something went wrong!',
    error: process.env.NODE_ENV === 'development' ? err.message : undefined
  });
});

export default app;
