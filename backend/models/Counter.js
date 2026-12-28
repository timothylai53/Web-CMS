import mongoose from 'mongoose';

/**
 * Counter Model
 * Purpose: Atomic sequence numbers for human-readable IDs
 * (e.g. ORD-20260101-001, QR-20260101-001). A single findOneAndUpdate
 * with $inc is atomic, so concurrent requests never get the same number.
 */

const counterSchema = new mongoose.Schema({
  _id: { type: String, required: true },
  seq: { type: Number, default: 0 }
});

const Counter = mongoose.model('Counter', counterSchema);

const todayStamp = () => {
  const date = new Date();
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}${month}${day}`;
};

// Returns e.g. "ORD-20260101-001" for prefix "ORD"
export const nextDailyId = async (prefix) => {
  const datePrefix = todayStamp();
  const counter = await Counter.findOneAndUpdate(
    { _id: `${prefix}-${datePrefix}` },
    { $inc: { seq: 1 } },
    { new: true, upsert: true }
  );
  return `${prefix}-${datePrefix}-${String(counter.seq).padStart(3, '0')}`;
};

export default Counter;
