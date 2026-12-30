import Message from '../models/Message.js';
import Order from '../models/Order.js';
import Quotation from '../models/Quotation.js';

// Who can write to whom. Customers write to any live caterer; a caterer writes to a customer who
// has asked them for a quote, booked them or written to them first; the super admin writes to
// anyone and can be answered. Customers never write to customers, nor caterers to caterers.
// Returns the reason a message is refused, or null when it can be sent.
export const chatRefusal = async (sender, receiver) => {
  if (sender.role === 'superadmin' || receiver.role === 'superadmin') return null;

  if (sender.role === receiver.role) {
    return 'Messages are only between customers and caterers.';
  }

  if (sender.role === 'customer') {
    const live = receiver.approvalStatus === 'approved' && receiver.isActive !== false;
    return live ? null : "This caterer isn't taking messages right now.";
  }

  const caterer = sender.userId;
  const customer = receiver._id;
  const [quote, order, message] = await Promise.all([
    Quotation.exists({ providerId: caterer, userId: customer }),
    Order.exists({ providerId: caterer, userId: customer }),
    Message.exists({ sender: customer, receiver: caterer })
  ]);
  return quote || order || message
    ? null
    : 'You can message a customer once they have sent you a quote, order or message.';
};
