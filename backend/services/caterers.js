import mongoose from 'mongoose';
import User from '../models/User.js';
import { Package } from '../models/Menu.js';
import { deriveArea } from '../utils/area.js';

/**
 * Public caterer data for the storefront.
 * Only approved, active providers are visible, and only non-private fields leave this module.
 */

export const VISIBLE_PROVIDER_QUERY = {
  role: 'cateringProvider',
  approvalStatus: 'approved',
  isActive: { $ne: false }
};

export const PUBLIC_PROVIDER_FIELDS = 'businessName logo banner aboutUs address gallery operatingDays operatingHours createdAt';

export const visibleProviderIds = async () =>
  (await User.find(VISIBLE_PROVIDER_QUERY).select('_id').lean()).map(user => user._id);

const round2 = (value) => Math.round(value * 100) / 100;

const pricePerPax = (pkg) => {
  const price = Number(pkg.price);
  if (!Number.isFinite(price)) return null;
  return pkg.isLumpSumPackage === true ? price / (Number(pkg.minPax) || 1) : price;
};

const summarisePackages = (packages) => {
  const prices = packages.map(pricePerPax).filter(value => value !== null);
  const mins = packages.map(pkg => Number(pkg.minPax)).filter(value => value > 0);
  const maxes = packages.map(pkg => Number(pkg.maxPax));
  return {
    packageCount: packages.length,
    minPricePerPax: prices.length ? round2(Math.min(...prices)) : null,
    paxRange: {
      min: mins.length ? Math.min(...mins) : null,
      // An open-ended package (no maxPax) means no upper limit for the caterer
      max: packages.length && maxes.every(value => value > 0) ? Math.max(...maxes) : null
    }
  };
};

// Map of providerId -> { rating, reviewCount }. Empty until the Review model exists.
const ratingsFor = async (providerIds) => {
  const Review = mongoose.models.Review;
  if (!Review || providerIds.length === 0) return new Map();
  const rows = await Review.aggregate([
    { $match: { providerId: { $in: providerIds } } },
    { $group: { _id: '$providerId', average: { $avg: '$rating' }, count: { $sum: 1 } } }
  ]);
  return new Map(rows.map(row => [String(row._id), {
    rating: Math.round(row.average * 10) / 10,
    reviewCount: row.count
  }]));
};

const shortAbout = (text) => {
  const value = String(text || '').trim();
  return value.length > 160 ? `${value.slice(0, 159).trimEnd()}…` : value;
};

export const buildCatererSummaries = async (providers) => {
  const ids = providers.map(provider => provider._id);
  const [packages, ratings] = await Promise.all([
    Package.find({ providerId: { $in: ids } }).select('providerId price minPax maxPax isLumpSumPackage').lean(),
    ratingsFor(ids)
  ]);

  const packagesByProvider = new Map();
  for (const pkg of packages) {
    const key = String(pkg.providerId);
    if (!packagesByProvider.has(key)) packagesByProvider.set(key, []);
    packagesByProvider.get(key).push(pkg);
  }

  return providers.map(provider => {
    const key = String(provider._id);
    const rating = ratings.get(key);
    return {
      _id: key,
      businessName: provider.businessName || '',
      logo: provider.logo || '',
      banner: provider.banner || '',
      about: shortAbout(provider.aboutUs),
      area: deriveArea(provider.address),
      operatingDays: provider.operatingDays || [],
      operatingHours: provider.operatingHours || {},
      ...summarisePackages(packagesByProvider.get(key) || []),
      rating: rating ? rating.rating : null,
      reviewCount: rating ? rating.reviewCount : 0,
      createdAt: provider.createdAt
    };
  });
};
