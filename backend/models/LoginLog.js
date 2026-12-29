import mongoose from 'mongoose';

/**
 * LoginLog Model
 * Purpose: Records login attempts (successful and failed) so the super admin
 * can review access activity from System Settings → System Logs.
 */

const loginLogSchema = new mongoose.Schema({
  email: { type: String, default: '' },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  role: { type: String, default: null },
  success: { type: Boolean, required: true },
  reason: { type: String, default: '' },
  ip: { type: String, default: '' },
  createdAt: { type: Date, default: Date.now }
});

loginLogSchema.index({ createdAt: -1 });
// For the sign-in limit (utils/signInLimit.js)
loginLogSchema.index({ email: 1, createdAt: -1 });
loginLogSchema.index({ ip: 1, createdAt: -1 });

const LoginLog = mongoose.model('LoginLog', loginLogSchema);

// Never let logging break the login itself
export const recordLogin = async (entry) => {
  try {
    await LoginLog.create(entry);
  } catch (error) {
    console.warn('Could not record login attempt:', error.message);
  }
};

export default LoginLog;
