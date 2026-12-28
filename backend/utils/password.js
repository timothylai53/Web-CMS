import User from '../models/User.js';
import { sendError } from './errors.js';

// PUT handler: the signed-in user changes their own password after confirming the current one
export const changePassword = async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;

    const user = await User.findById(req.user.userId);
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    const isMatch = await user.comparePassword(String(currentPassword || ''));
    // 400 rather than 401: the user is signed in, they just mistyped (a 401 reads as an expired session)
    if (!isMatch) {
      return res.status(400).json({ message: 'Current password is incorrect' });
    }

    if (!newPassword || String(newPassword).length < 6) {
      return res.status(400).json({ message: 'New password must be at least 6 characters long' });
    }

    // Assign the plain password; the User model's pre('save') hook hashes it.
    // (Hashing here as well would double-hash it and lock the user out.)
    user.password = String(newPassword);
    await user.save();

    res.json({ message: 'Password changed successfully' });
  } catch (error) {
    console.error('Error changing password:', error);
    sendError(res, error, { message: 'Server error', error: error.message });
  }
};
