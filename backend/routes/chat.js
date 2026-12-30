import express from 'express';
import mongoose from 'mongoose';
import multer from 'multer';
import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs';
import crypto from 'crypto';
import Message from '../models/Message.js';
import User from '../models/User.js';
import { authenticate } from '../middleware/auth.js';
import { sendError, validateObjectId } from '../utils/errors.js';
import { extensionFor } from '../utils/uploads.js';
import { limit } from '../middleware/security.js';
import { chatRefusal } from '../services/chatRules.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const router = express.Router();
router.param('userId', validateObjectId);

// Both ways of sending share one count
const chatLimit = limit('chatMessages');
const MAX_MESSAGE_LENGTH = 5000;

// Configure multer for chat file uploads
const uploadsDir = path.join(__dirname, '..', 'uploads', 'chat');
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadsDir),
  filename: (req, file, cb) => {
    // 128-bit random name: links to private chat files cannot be guessed
    cb(null, `chat-${crypto.randomBytes(16).toString('hex')}${extensionFor(file.mimetype)}`);
  }
});

const fileFilter = (req, file, cb) => {
  const allowedImages = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'];
  const allowedDocs = [
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'text/plain',
    'text/csv'
  ];
  if ([...allowedImages, ...allowedDocs].includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new Error('File type not allowed'), false);
  }
};

const upload = multer({
  storage,
  fileFilter,
  limits: { fileSize: 10 * 1024 * 1024 } // 10MB
});

// Get all conversations
router.get('/conversations', authenticate, async (req, res) => {
  try {
    const userId = req.user.userId;

    const me = new mongoose.Types.ObjectId(userId);

    // One pass over this user's messages: per contact, the newest message and how many of theirs
    // are unread. Then one lookup for the contacts themselves.
    const rows = await Message.aggregate([
      { $match: { $or: [{ sender: me }, { receiver: me }] } },
      { $sort: { createdAt: -1 } },
      { $group: {
        _id: { $cond: [{ $eq: ['$sender', me] }, '$receiver', '$sender'] },
        last: { $first: '$$ROOT' },
        unreadCount: { $sum: { $cond: [{ $and: [{ $eq: ['$receiver', me] }, { $eq: ['$read', false] }] }, 1, 0] } }
      } },
      { $sort: { 'last.createdAt': -1 } }
    ]);
    const contacts = await User.find({ _id: { $in: rows.map(row => row._id) } })
      .select('username fullName businessName role email');
    const byId = new Map(contacts.map(contact => [String(contact._id), contact]));

    const conversations = rows
      .filter(row => byId.has(String(row._id)))
      .map(({ _id, last, unreadCount }) => ({
        user: byId.get(String(_id)),
        lastMessage: {
          message: last.message,
          messageType: last.messageType || 'text',
          fileName: last.fileName,
          createdAt: last.createdAt,
          sender: last.sender
        },
        unreadCount
      }));

    res.json(conversations);
  } catch (error) {
    console.error('Error fetching conversations:', error);
    sendError(res, error, { message: 'Server error', error: error.message });
  }
});

// Get messages with a specific user
router.get('/messages/:userId', authenticate, async (req, res) => {
  try {
    const currentUserId = req.user.userId;
    const otherUserId = req.params.userId;

    // The latest 200, oldest first
    const messages = await Message.find({
      $or: [
        { sender: currentUserId, receiver: otherUserId },
        { sender: otherUserId, receiver: currentUserId }
      ]
    })
    .sort({ createdAt: -1 })
    .limit(200);

    res.json(messages.reverse());
  } catch (error) {
    console.error('Error fetching messages:', error);
    sendError(res, error, { message: 'Server error', error: error.message });
  }
});

// Send a text message
router.post('/send', authenticate, chatLimit, async (req, res) => {
  try {
    const { receiverId, message } = req.body;
    const senderId = req.user.userId;

    if (!receiverId || typeof message !== 'string' || !message.trim()) {
      return res.status(400).json({ message: 'Receiver and message are required' });
    }
    if (String(receiverId) === String(senderId)) {
      return res.status(400).json({ message: 'You cannot send a message to yourself' });
    }
    if (message.trim().length > MAX_MESSAGE_LENGTH) {
      return res.status(400).json({ message: `Messages can be up to ${MAX_MESSAGE_LENGTH} characters. Split it into a few messages.` });
    }

    const receiver = await User.findById(receiverId).select('role approvalStatus isActive');
    if (!receiver) {
      return res.status(404).json({ message: 'Receiver not found' });
    }
    const refusal = await chatRefusal(req.user, receiver);
    if (refusal) {
      return res.status(403).json({ message: refusal });
    }

    const newMessage = new Message({
      sender: senderId,
      receiver: receiverId,
      message: message.trim(),
      messageType: 'text'
    });

    await newMessage.save();
    res.status(201).json(newMessage);
  } catch (error) {
    console.error('Error sending message:', error);
    sendError(res, error, { message: 'Server error', error: error.message });
  }
});

// Send a file (image or document)
router.post('/send-file', authenticate, chatLimit, upload.single('file'), async (req, res) => {
  try {
    const { receiverId } = req.body;
    const senderId = req.user.userId;
    const file = req.file;

    if (!receiverId || !file) {
      return res.status(400).json({ message: 'Receiver and file are required' });
    }
    if (String(receiverId) === String(senderId)) {
      fs.unlink(file.path, () => {});
      return res.status(400).json({ message: 'You cannot send a message to yourself' });
    }

    const receiver = await User.findById(receiverId).select('role approvalStatus isActive');
    if (!receiver) {
      fs.unlink(file.path, () => {});
      return res.status(404).json({ message: 'Receiver not found' });
    }
    const refusal = await chatRefusal(req.user, receiver);
    if (refusal) {
      fs.unlink(file.path, () => {});
      return res.status(403).json({ message: refusal });
    }

    // Determine message type from mimetype
    const isImage = file.mimetype.startsWith('image/');
    const messageType = isImage ? 'image' : 'document';
    const fileUrl = `/uploads/chat/${file.filename}`;

    const newMessage = new Message({
      sender: senderId,
      receiver: receiverId,
      message: isImage ? '📷 Photo' : `📄 ${file.originalname}`,
      messageType,
      fileName: file.originalname,
      fileSize: file.size,
      fileUrl
    });

    await newMessage.save();
    res.status(201).json(newMessage);
  } catch (error) {
    console.error('Error sending file:', error);
    sendError(res, error, { message: 'Server error', error: error.message });
  }
});

// Mark all messages from a specific user as read
router.put('/read/:userId', authenticate, async (req, res) => {
  try {
    const currentUserId = req.user.userId;
    const senderUserId = req.params.userId;

    await Message.updateMany(
      { sender: senderUserId, receiver: currentUserId, read: false },
      { read: true }
    );

    res.json({ message: 'Messages marked as read' });
  } catch (error) {
    console.error('Error marking messages as read:', error);
    sendError(res, error, { message: 'Server error', error: error.message });
  }
});

// Get total unread message count
router.get('/unread-count', authenticate, async (req, res) => {
  try {
    const userId = req.user.userId;
    const unreadCount = await Message.countDocuments({
      receiver: userId,
      read: false
    });
    res.json({ unreadCount });
  } catch (error) {
    console.error('Error getting unread count:', error);
    sendError(res, error, { message: 'Server error', error: error.message });
  }
});

export default router;
