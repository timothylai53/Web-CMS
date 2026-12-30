import express from 'express';
import Notification from '../models/Notification.js';
import { authenticate } from '../middleware/auth.js';
import { sendError, validateObjectId } from '../utils/errors.js';

const router = express.Router();
router.param('id', validateObjectId);
router.use(authenticate);

const SHOWN = 30;
const unreadFor = (userId) => Notification.countDocuments({ userId, read: false });

// The newest notifications and how many are unread
router.get('/', async (req, res) => {
  try {
    const [notifications, unreadCount] = await Promise.all([
      Notification.find({ userId: req.user.userId }).sort({ createdAt: -1, _id: -1 }).limit(SHOWN).lean(),
      unreadFor(req.user.userId)
    ]);
    res.json({ notifications, unreadCount });
  } catch (error) {
    sendError(res, error, { message: 'Failed to load notifications' });
  }
});

router.put('/read-all', async (req, res) => {
  try {
    await Notification.updateMany({ userId: req.user.userId, read: false }, { read: true });
    res.json({ unreadCount: 0 });
  } catch (error) {
    sendError(res, error, { message: 'Failed to update notifications' });
  }
});

router.put('/:id/read', async (req, res) => {
  try {
    const notification = await Notification.findOneAndUpdate({ _id: req.params.id, userId: req.user.userId }, { read: true });
    if (!notification) {
      return res.status(404).json({ message: 'Notification not found' });
    }
    res.json({ unreadCount: await unreadFor(req.user.userId) });
  } catch (error) {
    sendError(res, error, { message: 'Failed to update notification' });
  }
});

export default router;
