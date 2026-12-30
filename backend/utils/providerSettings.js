// What a caterer may save as their order rules and payment QR. The same limits as the profile form,
// checked again here because the form is not the only way to call the API.

import { isValidDocumentData } from './errors.js';

export const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
export const OPERATION_FIELDS = ['serviceAreaType', 'deliveryRadius', 'serviceLocations', 'leadTimeDays', 'minimumOrderValue', 'operatingDays', 'operatingHours'];

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const isNumber = value => typeof value === 'number' && Number.isFinite(value);
const isText = value => typeof value === 'string' && value.trim().length > 0 && value.length <= 60;

// null when the rules can be saved, otherwise the reason, worded like the form's own messages
export function operationsProblem(rules) {
  const { serviceAreaType, deliveryRadius, serviceLocations, leadTimeDays, minimumOrderValue, operatingDays, operatingHours } = rules;

  if (!['radius', 'specific'].includes(serviceAreaType)) return 'Choose a delivery area: a distance, or specific states.';
  if (serviceAreaType === 'radius' && !(isNumber(deliveryRadius) && deliveryRadius >= 1 && deliveryRadius <= 100)) {
    return 'Enter a distance from 1 to 100 km.';
  }
  if (serviceAreaType === 'specific' && !(Array.isArray(serviceLocations) && serviceLocations.length > 0 && serviceLocations.length <= 30 && serviceLocations.every(isText))) {
    return 'Pick at least one state.';
  }
  if (!(Number.isInteger(leadTimeDays) && leadTimeDays >= 1 && leadTimeDays <= 30)) return 'Enter a whole number of days from 1 to 30.';
  if (!(isNumber(minimumOrderValue) && minimumOrderValue >= 0)) return 'Enter an amount of RM 0 or more.';
  if (!(Array.isArray(operatingDays) && operatingDays.length > 0 && operatingDays.every(day => DAYS.includes(day)))) {
    return 'Open on at least one day.';
  }
  const hoursOk = operatingDays.every(day => {
    const hours = operatingHours?.[day];
    return TIME.test(hours?.open ?? '') && TIME.test(hours?.close ?? '') && hours.close > hours.open;
  });
  if (!hoursOk) return 'Each open day needs a closing time after its opening time.';
  return null;
}

// Customers see the QR on the payment page, so it has to be a real picture or PDF
export const qrProblem = (value) => (isValidDocumentData(value) ? null : 'Upload the QR code as a JPG, PNG or PDF file.');

// Logo, banner and gallery appear on public pages: an uploaded image, or a web link (the demo shops
// use photo-site links). Nothing else, so no other kind of link or file can be put in front of visitors.
const IMAGE_DATA_URL = /^data:image\/(png|jpe?g|gif|webp);base64,[A-Za-z0-9+/=\s]+$/;
const isPicture = value => value === null || value === undefined || value === '' ||
  (typeof value === 'string' && (IMAGE_DATA_URL.test(value) || /^https?:\/\/[^\s"'<>]+$/i.test(value)));
export const MAX_GALLERY_PHOTOS = 12;

export function brandingProblem({ logo, banner, gallery }) {
  if (!isPicture(logo) || !isPicture(banner)) return 'Upload the logo and banner as a picture (JPG, PNG, WebP or GIF).';
  if (gallery !== undefined && gallery !== null) {
    if (!Array.isArray(gallery) || gallery.length > MAX_GALLERY_PHOTOS) return `The gallery holds up to ${MAX_GALLERY_PHOTOS} photos.`;
    if (!gallery.every(photo => photo && isPicture(photo))) return 'Each gallery photo must be a picture (JPG, PNG, WebP or GIF).';
  }
  return null;
}
