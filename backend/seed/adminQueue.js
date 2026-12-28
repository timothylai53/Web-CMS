import User from '../models/User.js';
import { samplePdf } from './sampleDocument.js';

const DAY = 24 * 60 * 60 * 1000;

// Work waiting for the super admin, so the admin portal has something to act on in a demo:
// one new caterer application with its documents, and one name change from an approved caterer.
export const seedAdminQueue = async (password) => {
  await User.create({
    username: 'warisankampung',
    email: 'warisan@demo.caterflow.local',
    password,
    role: 'cateringProvider',
    approvalStatus: 'pending',
    isActive: true,
    fullName: 'Nurul Huda Yusof',
    phone: '019-4455667',
    businessName: 'Warisan Kampung Catering',
    address: 'Lot 12, Jalan Merbau, Kampung Baru Sungai Buloh, Selangor',
    aboutUs: 'Home-style kampung dishes for kenduri, aqiqah and surau events of up to 400 guests.',
    bankName: 'Bank Islam',
    accountHolderName: 'Nurul Huda Yusof',
    bankAccount: '1201 0034 5678 90',
    businessRegistration: samplePdf('Business registration - Warisan Kampung Catering'),
    foodLicense: samplePdf('Food handling licence - Warisan Kampung Catering'),
    bankStatement: samplePdf('Bank statement - Warisan Kampung Catering'),
    halalCertificate: samplePdf('Halal certificate - Warisan Kampung Catering'),
    createdAt: new Date(Date.now() - 1 * DAY)
  });

  await User.updateOne(
    { email: 'greenleaf@demo.caterflow.local' },
    { businessNamePending: true, pendingBusinessName: 'Green Leaf Catering Co.' }
  );
};
