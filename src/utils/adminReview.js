// What the super-admin reviews: new caterer applications and approved caterers' profile changes.

// Profile changes an approved caterer can submit; the server keeps the new value in `pending`
// and sets `flag` until the admin approves or rejects it.
export const PENDING_CHANGES = [
  { field: 'businessName', flag: 'businessNamePending', pending: 'pendingBusinessName', label: 'Business name' },
  { field: 'bankAccount', flag: 'bankAccountPending', pending: 'pendingBankAccount', label: 'Bank account' },
  { field: 'businessRegistration', flag: 'businessRegistrationPending', pending: 'pendingBusinessRegistration', label: 'Business registration / SSM', isDocument: true },
  { field: 'foodLicense', flag: 'foodLicensePending', pending: 'pendingFoodLicense', label: 'Food license', isDocument: true },
  { field: 'bankStatement', flag: 'bankStatementPending', pending: 'pendingBankStatement', label: 'Bank statement', isDocument: true },
  { field: 'halalCertificate', flag: 'halalCertificatePending', pending: 'pendingHalalCertificate', label: 'Halal certificate', isDocument: true }
]

export const DOC_LABELS = {
  businessRegistration: 'Business registration / SSM',
  foodLicense: 'Food license',
  licenseDocument: 'F&B license',
  bankStatement: 'Bank statement',
  halalCertificate: 'Halal certificate'
}

export function pendingChangesOf(provider) {
  return PENDING_CHANGES
    .filter(change => provider?.[change.flag])
    .map(change => ({ ...change, current: provider[change.field], requested: provider[change.pending] }))
}

export function hasPendingChanges(provider) {
  return PENDING_CHANGES.some(change => provider?.[change.flag])
}

export function applicationStatus(provider) {
  const status = provider?.approvalStatus
  return status === 'approved' || status === 'rejected' ? status : 'pending'
}

export function rejectionReasonError(text) {
  return String(text ?? '').trim() ? '' : 'Give a reason so the caterer knows what to fix'
}

export function providerDocuments(provider) {
  return Object.entries(DOC_LABELS)
    .filter(([key]) => provider?.[key])
    .map(([key, label]) => ({ key, label, src: provider[key] }))
}
