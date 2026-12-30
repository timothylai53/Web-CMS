import Notification from '../models/Notification.js';
import { dayKey, formatDay } from '../utils/availability.js';

// Saves a notification. Never throws: a failed notification must not fail the booking step behind it.
export const notify = async (userId, { type, title, body = '', link = '', refId = null }) => {
  if (!userId) return;
  try {
    await Notification.create({ userId, type, title, body, link, refId });
  } catch (error) {
    console.warn('Could not save notification:', error.message);
  }
};

// Wording shared by the routes that send notifications
export const money = (amount) => `RM ${(Number(amount) || 0).toLocaleString('en-MY', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
export const eventDay = (date) => formatDay(dayKey(date));
