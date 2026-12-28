import mongoose from 'mongoose';

/**
 * Error helpers
 * Purpose: Turn client mistakes (bad ids, failed validation, duplicates)
 * into 4xx responses instead of generic 500 "Server error" replies.
 */

// Returns { status, message } for known client-side errors, or null
export const classifyError = (error) => {
  if (!error) return null;
  if (error.status && error.status < 500) {
    return { status: error.status, message: error.message };
  }
  if (error.name === 'ValidationError') {
    const first = Object.values(error.errors || {})[0];
    return { status: 400, message: first?.message || 'Invalid data' };
  }
  if (error.name === 'CastError') {
    return { status: 400, message: `Invalid value for ${error.path}` };
  }
  if (error.code === 11000) {
    const field = Object.keys(error.keyValue || error.keyPattern || {})[0] || 'value';
    return { status: 409, message: `That ${field} is already in use` };
  }
  return null;
};

// Use in route catch blocks: sendError(res, error, { message: 'Server error' })
export const sendError = (res, error, fallbackBody = { message: 'Server error' }) => {
  const known = classifyError(error);
  if (known) {
    return res.status(known.status).json({ message: known.message });
  }
  console.error(error);
  return res.status(500).json({ ...fallbackBody, error: error?.message });
};

// router.param('id', validateObjectId) -> 400 for malformed ids before the handler runs
export const validateObjectId = (req, res, next, value) => {
  if (!mongoose.Types.ObjectId.isValid(value)) {
    return res.status(400).json({ message: 'Invalid id' });
  }
  next();
};

export const httpError = (status, message) => {
  const error = new Error(message);
  error.status = status;
  return error;
};

// Verification documents are stored as data URLs; only accept images and PDFs
// so a crafted value (e.g. a javascript: URL) can never reach an <iframe>/<img>.
const DOCUMENT_DATA_URL = /^data:(image\/(png|jpe?g|gif|webp)|application\/pdf);base64,[A-Za-z0-9+/=\s]+$/;
export const isValidDocumentData = (value) =>
  value === undefined || value === null || value === '' ||
  (typeof value === 'string' && DOCUMENT_DATA_URL.test(value));

// Escape user-provided text before putting it into HTML (emails)
export const escapeHtml = (value) => String(value ?? '')
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;')
  .replace(/'/g, '&#39;');
