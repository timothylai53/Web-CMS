import mongoose from 'mongoose';

/**
 * SystemConfig Model
 * Purpose: Platform-wide switches managed by the super admin.
 * Stored as a single document with _id "global".
 */

const systemConfigSchema = new mongoose.Schema({
  _id: { type: String, default: 'global' },
  maintenanceMode: { type: Boolean, default: false },
  registrationEnabled: { type: Boolean, default: true },
  providerRegistrationEnabled: { type: Boolean, default: true },
  updatedAt: { type: Date, default: Date.now }
});

const SystemConfig = mongoose.model('SystemConfig', systemConfigSchema);

export const CONFIG_FIELDS = ['maintenanceMode', 'registrationEnabled', 'providerRegistrationEnabled'];

export const getSystemConfig = async () => {
  const config = await SystemConfig.findById('global').lean();
  const defaults = { maintenanceMode: false, registrationEnabled: true, providerRegistrationEnabled: true };
  return { ...defaults, ...(config || {}) };
};

export const updateSystemConfig = async (changes) => {
  const updates = { updatedAt: new Date() };
  for (const field of CONFIG_FIELDS) {
    if (typeof changes?.[field] === 'boolean') updates[field] = changes[field];
  }
  await SystemConfig.findByIdAndUpdate('global', updates, { upsert: true, new: true });
  return getSystemConfig();
};

export default SystemConfig;
